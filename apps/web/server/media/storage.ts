import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
export const bucket = () => process.env.S3_BUCKET ?? "crop-advisory-local";
export const storage = () =>
  new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION ?? "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY ?? "",
      secretAccessKey: process.env.S3_SECRET_KEY ?? "",
    },
  });
export async function ensureBucket() {
  const client = storage();
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket() }));
  } catch (error) {
    if (
      (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode !== 404
    )
      throw error;
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucket() }));
    } catch (createError) {
      if (!String(createError).includes("BucketAlreadyOwnedByYou"))
        throw createError;
    }
  }
}
export async function putPrivate(
  key: string,
  bytes: Uint8Array,
  contentType: string,
) {
  await ensureBucket();
  await storage().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
  );
}
export async function readPrivate(key: string) {
  const object = await storage().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  if (!object.Body) throw new Error("missing_media");
  return object.Body.transformToByteArray();
}
export async function deletePrivate(key: string) {
  await storage().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
export async function signedUpload(
  key: string,
  contentType: string,
  bytes: Uint8Array,
) {
  await ensureBucket();
  return getSignedUrl(
    storage(),
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      ContentType: contentType,
      ContentLength: bytes.byteLength,
      Body: bytes,
    }),
    { expiresIn: 300 },
  );
}
