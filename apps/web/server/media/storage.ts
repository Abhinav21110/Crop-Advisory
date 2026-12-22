import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { del, get, put } from "@vercel/blob";

const hasBlobStore = () => Boolean(process.env.BLOB_STORE_ID);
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
  const abortSignal = AbortSignal.timeout(20000);
  if (hasBlobStore()) {
    await put(key, Buffer.from(bytes), {
      access: "private",
      contentType,
      allowOverwrite: true,
      abortSignal,
    });
    return;
  }
  await ensureBucket();
  await storage().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: bytes,
      ContentType: contentType,
    }),
    { abortSignal },
  );
}
export async function readPrivate(key: string) {
  if (hasBlobStore()) {
    const object = await get(key, { access: "private", useCache: false });
    if (!object?.stream) throw new Error("missing_media");
    return new Uint8Array(await new Response(object.stream).arrayBuffer());
  }
  const object = await storage().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  if (!object.Body) throw new Error("missing_media");
  return object.Body.transformToByteArray();
}
export async function deletePrivate(key: string) {
  if (hasBlobStore()) {
    await del(key);
    return;
  }
  await storage().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
