import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { configDotenv } from "dotenv";

configDotenv();

console.log("ENV FROM STORAGE: ")
console.log(process.env);

export const s3 = new S3Client({
    region: process.env.S3_REGION ?? "",
    endpoint: process.env.S3_ENDPOINT ?? "",
    forcePathStyle: true,
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    }
});

const BUCKET = process.env.S3_BUCKET ?? "";

export async function putObject(key: string, body: Buffer, contentType: string) {
    await s3.send(
        new PutObjectCommand({
            Bucket: BUCKET,
            Key: key,
            Body: body,
            ContentType: contentType,
            CacheControl: "public, max-age=31536000, immutable"
        })
    )
}

export async function deleteObject(key: string) {
    await s3.send(new DeleteObjectCommand({Bucket: BUCKET, Key: key}));
}