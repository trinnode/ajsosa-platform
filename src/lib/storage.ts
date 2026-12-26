import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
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
