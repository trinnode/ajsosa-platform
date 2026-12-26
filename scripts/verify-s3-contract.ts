import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetBucketCorsCommand,
  GetBucketVersioningCommand,
  GetObjectCommand,
  GetObjectTaggingCommand,
  GetPublicAccessBlockCommand,
  HeadObjectCommand,
  PutObjectCommand,
  PutObjectTaggingCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(name + " is required");
  return value;
}

async function main() {
  if (process.env.S3_ACCEPT_RELEASE_TESTS !== "YES") throw new Error("Set S3_ACCEPT_RELEASE_TESTS=YES to authorise isolated storage contract tests");
  const bucket = required("S3_BUCKET");
  const endpoint = required("S3_ENDPOINT");
  const parsedOrigin = new URL(required("S3_TEST_ORIGIN"));
  if (parsedOrigin.protocol !== "https:") throw new Error("S3_TEST_ORIGIN must use HTTPS");
  const origin = parsedOrigin.origin;
  const prefix = required("S3_TEST_PREFIX");
  if (!/^release-validation\/[A-Za-z0-9._/-]*$/.test(prefix) || prefix.includes("..") || prefix.startsWith("/")) {
    throw new Error("S3_TEST_PREFIX must be a dedicated release-validation/ prefix");
  }
  const client = new S3Client({
    endpoint,
    region: process.env.S3_REGION || "auto",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: { accessKeyId: required("S3_ACCESS_KEY_ID"), secretAccessKey: required("S3_SECRET_ACCESS_KEY") },
  });
  const runId = randomUUID();
  const sourceKey = prefix + runId + "/source.txt";
  const copyKey = prefix + runId + "/copy.txt";
  const sourceVersions: string[] = [];
  let sourceTouched = false;
  let copyVersion: string | undefined;
  let copyTouched = false;

  try {
    const [versioning, cors, publicAccess] = await Promise.all([
      client.send(new GetBucketVersioningCommand({ Bucket: bucket })),
      client.send(new GetBucketCorsCommand({ Bucket: bucket })),
      client.send(new GetPublicAccessBlockCommand({ Bucket: bucket })),
    ]);
    if (versioning.Status !== "Enabled") throw new Error("Bucket versioning must be enabled");
    const block = publicAccess.PublicAccessBlockConfiguration;
    if (!block || !block.BlockPublicAcls || !block.IgnorePublicAcls || !block.BlockPublicPolicy || !block.RestrictPublicBuckets) {
      throw new Error("All S3 public access block controls must be enabled");
    }
    const rules = cors.CORSRules || [];
    const originRule = rules.find(rule => (rule.AllowedOrigins || []).includes(origin));
    if (!originRule || !(originRule.AllowedMethods || []).includes("PUT") || !(originRule.AllowedMethods || []).includes("GET")) {
      throw new Error("Bucket CORS must explicitly allow the production origin for PUT and GET");
    }
    const headers = originRule.AllowedHeaders || [];
    if (!headers.includes("*") && !headers.some(header => header.toLowerCase() === "content-type")) {
      throw new Error("Bucket CORS must allow Content-Type");
    }
    if (!(originRule.ExposeHeaders || []).some(header => header.toLowerCase() === "etag")) {
      throw new Error("Bucket CORS must expose ETag for upload verification");
    }

    const payload = "AJSOSA isolated storage release contract " + runId;
    const put = await client.send(new PutObjectCommand({
      Bucket: bucket, Key: sourceKey, Body: payload, ContentType: "text/plain",
      Metadata: { "release-validation": "true" },
    }));
    sourceTouched = true;
    if (!put.VersionId) throw new Error("Bucket did not return a version ID for the uploaded test object");
    sourceVersions.push(put.VersionId);
    const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: sourceKey }));
    if (head.ContentLength !== Buffer.byteLength(payload) || head.ContentType !== "text/plain") {
      throw new Error("S3 object metadata or content length did not round-trip");
    }
    const get = await client.send(new GetObjectCommand({ Bucket: bucket, Key: sourceKey }));
    const downloaded = await get.Body?.transformToString();
    if (downloaded !== payload) throw new Error("S3 download content did not match the uploaded object");

    const overwrite = await client.send(new PutObjectCommand({ Bucket: bucket, Key: sourceKey, Body: payload + " version two", ContentType: "text/plain" }));
    sourceTouched = true;
    if (!overwrite.VersionId) throw new Error("Bucket did not retain the overwritten object version");
    sourceVersions.push(overwrite.VersionId);
    const restored = await client.send(new GetObjectCommand({ Bucket: bucket, Key: sourceKey, VersionId: put.VersionId }));
    if (await restored.Body?.transformToString() !== payload) throw new Error("Previous S3 object version could not be restored");

    const copy = await client.send(new CopyObjectCommand({
      Bucket: bucket, Key: copyKey, CopySource: bucket + "/" + sourceKey,
      MetadataDirective: "COPY",
    }));
    copyTouched = true;
    copyVersion = copy.VersionId;
    if (!copyVersion) throw new Error("Bucket did not return a version ID for the copied object");
    const copied = await client.send(new GetObjectCommand({ Bucket: bucket, Key: copyKey }));
    if (await copied.Body?.transformToString() !== payload) throw new Error("S3 copy did not preserve object content");

    await client.send(new PutObjectTaggingCommand({
      Bucket: bucket, Key: sourceKey,
      Tagging: { TagSet: [{ Key: "purpose", Value: "release-validation" }] },
    }));
    const tags = await client.send(new GetObjectTaggingCommand({ Bucket: bucket, Key: sourceKey }));
    if (!tags.TagSet?.some(tag => tag.Key === "purpose" && tag.Value === "release-validation")) {
      throw new Error("S3 object tagging did not round-trip");
    }
    process.stdout.write(JSON.stringify({
      event: "s3_release_contract_passed",
      bucket,
      origin,
      versioning: versioning.Status,
      publicAccessBlocked: true,
      cors: "PUT and GET configured",
      operations: ["put", "head", "get", "version-restore", "copy", "tag", "delete"],
    }) + "\n");
  } finally {
    const removals = sourceVersions.map(VersionId => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: sourceKey, VersionId })));
    if (sourceTouched && sourceVersions.length < 2) removals.push(client.send(new DeleteObjectCommand({ Bucket: bucket, Key: sourceKey })));
    if (copyVersion) removals.push(client.send(new DeleteObjectCommand({ Bucket: bucket, Key: copyKey, VersionId: copyVersion })));
    else if (copyTouched) removals.push(client.send(new DeleteObjectCommand({ Bucket: bucket, Key: copyKey })));
    const cleanup = await Promise.allSettled(removals);
    client.destroy();
    const cleanupFailures = cleanup.filter(result => result.status === "rejected");
    if (cleanupFailures.length) throw new Error("S3 contract test could not remove every temporary object version");
  }
}

main().catch(error => {
  process.stderr.write("S3 release contract failed: " + (error instanceof Error ? error.message : "unknown error") + "\n");
  process.exitCode = 1;
});
