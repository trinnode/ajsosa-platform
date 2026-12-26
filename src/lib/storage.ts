import { CopyObjectCommand, DeleteObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";
import { createConnection } from "node:net";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PutObjectCommand } from "@aws-sdk/client-s3";

function getStorageClient() {
  const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error("Private object storage is not configured");
  }
  return new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: S3_ENDPOINT,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
  });
}

function bucketName() {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET is not configured");
  return bucket;
}

export async function createPrivateUploadUrl(input: {
  objectKey: string;
  contentType: string;
  contentLength: number;
}) {
  const command = new PutObjectCommand({
    Bucket: bucketName(),
    Key: input.objectKey,
    ContentType: input.contentType,
    ContentLength: input.contentLength,
  });
  const uploadUrl = await getSignedUrl(getStorageClient(), command, { expiresIn: 300 });
  return { uploadUrl, expiresIn: 300 };
}

export async function inspectPrivateObject(objectKey: string) {
  const client = getStorageClient();
  const result = await client.send(new HeadObjectCommand({ Bucket: bucketName(), Key: objectKey }));
  const sample = await client.send(new GetObjectCommand({ Bucket: bucketName(), Key: objectKey, Range: "bytes=0-15" }));
  const bytes = sample.Body ? await sample.Body.transformToByteArray() : new Uint8Array();
  const type = result.ContentType;
  const signatureValid = type === "image/jpeg" ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : type === "image/png" ? bytes.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10"
    : type === "image/webp" ? String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    : type === "application/pdf" ? String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
    : false;
  return { contentType: type, contentLength: result.ContentLength ?? 0, signatureValid };
}

export async function createPrivateDownloadUrl(objectKey: string, expiresIn = 60) {
  const command = new GetObjectCommand({ Bucket: bucketName(), Key: objectKey });
  return getSignedUrl(getStorageClient(), command, { expiresIn });
}


const MAX_SCANNED_FILE_BYTES = 10 * 1024 * 1024;

export function scanBufferWithClamAv(bytes: Uint8Array): Promise<"CLEAN" | "INFECTED"> {
  const host = process.env.CLAMD_HOST;
  const port = Number(process.env.CLAMD_PORT || 3310);
  const timeoutMs = Number(process.env.CLAMD_TIMEOUT_MS || 30_000);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    return Promise.reject(new Error("MALWARE_SCANNER_UNAVAILABLE"));
  }
  if (bytes.byteLength > MAX_SCANNED_FILE_BYTES) {
    return Promise.reject(new Error("MEDIA_TOO_LARGE"));
  }

  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port });
    let response = "";
    let settled = false;
    const finish = (error?: Error, result?: "CLEAN" | "INFECTED") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve(result!);
    };
    const timer = setTimeout(() => finish(new Error("MALWARE_SCANNER_TIMEOUT")), timeoutMs);
    socket.once("connect", () => {
      socket.write(Buffer.from("zINSTREAM\0", "binary"));
      for (let offset = 0; offset < bytes.byteLength; offset += 64 * 1024) {
        const chunk = Buffer.from(bytes.subarray(offset, Math.min(offset + 64 * 1024, bytes.byteLength)));
        const length = Buffer.alloc(4);
        length.writeUInt32BE(chunk.length, 0);
        socket.write(length);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
      if (!response.includes("\0")) return;
      const result = response.replace(/\0/g, "").trim();
      if (result.endsWith(" OK")) finish(undefined, "CLEAN");
      else if (result.includes(" FOUND")) finish(undefined, "INFECTED");
      else finish(new Error("MALWARE_SCANNER_ERROR"));
    });
    socket.once("error", () => finish(new Error("MALWARE_SCANNER_UNAVAILABLE")));
    socket.once("close", () => {
      if (!settled) finish(new Error("MALWARE_SCANNER_UNAVAILABLE"));
    });
  });
}

function copySource(objectKey: string) {
  return encodeURIComponent(bucketName() + "/" + objectKey).replace(/%2F/g, "/");
}

async function movePrivateObject(objectKey: string, destinationKey: string, metadata: Record<string, string>) {
  const client = getStorageClient();
  const source = await client.send(new HeadObjectCommand({ Bucket: bucketName(), Key: objectKey }));
  await client.send(new CopyObjectCommand({
    Bucket: bucketName(),
    Key: destinationKey,
    CopySource: copySource(objectKey),
    MetadataDirective: "REPLACE",
    Metadata: { ...(source.Metadata || {}), ...metadata },
    ContentType: source.ContentType,
    ContentDisposition: source.ContentDisposition,
    CacheControl: source.CacheControl,
    TaggingDirective: "REPLACE",
    Tagging: Object.entries(metadata).map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&"),
  }));
  await client.send(new DeleteObjectCommand({ Bucket: bucketName(), Key: objectKey }));
}

export async function scanPrivateObject(objectKey: string): Promise<"CLEAN" | "INFECTED"> {
  const result = await getStorageClient().send(new GetObjectCommand({ Bucket: bucketName(), Key: objectKey }));
  if (!result.Body) throw new Error("MEDIA_MISSING");
  if ((result.ContentLength ?? 0) > MAX_SCANNED_FILE_BYTES) throw new Error("MEDIA_TOO_LARGE");
  const bytes = await result.Body.transformToByteArray();
  return scanBufferWithClamAv(bytes);
}

export async function promotePrivateObject(objectKey: string, ownerId: string) {
  const filename = objectKey.split("/").pop();
  if (!filename) throw new Error("INVALID_MEDIA_OWNER");
  let approvedKey: string;
  if (objectKey.startsWith("staging/content/" + ownerId + "/")) approvedKey = "private/content/" + ownerId + "/" + filename;
  else if (objectKey.startsWith("staging/receipts/" + ownerId + "/")) approvedKey = "private/receipts/" + ownerId + "/" + filename;
  else throw new Error("INVALID_MEDIA_OWNER");
  await movePrivateObject(objectKey, approvedKey, { scanStatus: "clean", scannedAt: new Date().toISOString() });
  return approvedKey;
}

export async function quarantinePrivateObject(objectKey: string, ownerId: string) {
  const filename = objectKey.split("/").pop() || "unknown";
  let quarantineKey: string;
  if (objectKey.startsWith("staging/content/" + ownerId + "/")) quarantineKey = "quarantine/content/" + ownerId + "/" + Date.now() + "-" + filename;
  else if (objectKey.startsWith("staging/receipts/" + ownerId + "/")) quarantineKey = "quarantine/receipts/" + ownerId + "/" + Date.now() + "-" + filename;
  else throw new Error("INVALID_MEDIA_OWNER");
  await movePrivateObject(objectKey, quarantineKey, { scanStatus: "infected", quarantinedAt: new Date().toISOString() });
  return quarantineKey;
}


export async function cleanupContentStorage(referencedKeys: Set<string>, options: { stagingAgeMs?: number; orphanAgeMs?: number; quarantineAgeMs?: number } = {}) {
  const client = getStorageClient();
  const now = Date.now();
  const rules = [
    { prefix: "staging/content/", age: options.stagingAgeMs ?? 24 * 60 * 60 * 1000, referenced: false },
    { prefix: "staging/receipts/", age: options.stagingAgeMs ?? 24 * 60 * 60 * 1000, referenced: false },
    { prefix: "private/content/", age: options.orphanAgeMs ?? 24 * 60 * 60 * 1000, referenced: true },
    { prefix: "private/receipts/", age: options.orphanAgeMs ?? 24 * 60 * 60 * 1000, referenced: true },
    { prefix: "quarantine/content/", age: options.quarantineAgeMs ?? 30 * 24 * 60 * 60 * 1000, referenced: false },
    { prefix: "quarantine/receipts/", age: options.quarantineAgeMs ?? 30 * 24 * 60 * 60 * 1000, referenced: false },
  ];
  const deleted: string[] = [];
  for (const rule of rules) {
    let continuationToken: string | undefined;
    do {
      const page = await client.send(new ListObjectsV2Command({
        Bucket: bucketName(), Prefix: rule.prefix, ContinuationToken: continuationToken,
      }));
      const candidates = (page.Contents || []).filter(item =>
        item.Key && item.LastModified && now - item.LastModified.getTime() >= rule.age &&
        (!rule.referenced || !referencedKeys.has(item.Key)),
      );
      for (let offset = 0; offset < candidates.length; offset += 1000) {
        const batch = candidates.slice(offset, offset + 1000);
        if (!batch.length) continue;
        const result = await client.send(new DeleteObjectsCommand({
          Bucket: bucketName(),
          Delete: { Objects: batch.map(item => ({ Key: item.Key! })), Quiet: true },
        }));
        if (result.Errors?.length) throw new Error("CONTENT_CLEANUP_FAILED");
        deleted.push(...batch.map(item => item.Key!));
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
  }
  return { deletedCount: deleted.length };
}


export async function checkMalwareScanner(): Promise<boolean> {
  const host = process.env.CLAMD_HOST;
  const port = Number(process.env.CLAMD_PORT || 3310);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return false;
  return new Promise(resolve => {
    const socket = createConnection({ host, port });
    let response = "";
    let settled = false;
    const finish = (healthy: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(healthy);
    };
    const timer = setTimeout(() => finish(false), 2500);
    socket.once("connect", () => socket.write(Buffer.from("zPING\0", "binary")));
    socket.on("data", chunk => {
      response += chunk.toString("utf8");
      if (response.includes("\\0")) finish(response.replace(/\\0/g, "").trim() === "PONG");
    });
    socket.once("error", () => finish(false));
    socket.once("close", () => { if (!settled) finish(false); });
  });
}
