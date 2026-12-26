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
  const result = await getStorageClient().send(
    new HeadObjectCommand({ Bucket: bucketName(), Key: objectKey }),
  );
  return {
    contentType: result.ContentType,
    contentLength: result.ContentLength ?? 0,
  };
}

export async function createPrivateDownloadUrl(objectKey: string, expiresIn = 60) {
  const command = new GetObjectCommand({ Bucket: bucketName(), Key: objectKey });
  return getSignedUrl(getStorageClient(), command, { expiresIn });
}
