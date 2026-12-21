import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const maxObjectBytes = 50_000_000;

function root() {
  return resolve(process.env.SIPER_OBJECT_ROOT ?? ".siper-objects");
}

function objectPath(key: string) {
  if (!key || key.length > 500) throw new Error("invalid_object_key");
  const digest = createHash("sha256").update(key).digest("hex");
  return resolve(root(), digest.slice(0, 2), digest);
}

function encryptionKey() {
  const value = process.env.SIPER_OBJECT_ENCRYPTION_KEY;
  if (!value || !/^[0-9a-fA-F]{64}$/.test(value)) throw new Error("object_storage_not_configured");
  return Buffer.from(value, "hex");
}

export function checksum(body: Buffer) {
  return createHash("sha256").update(body).digest("hex");
}

export async function putObject(key: string, body: Buffer) {
  if (body.length < 1 || body.length > maxObjectBytes) throw new Error("object_size_invalid");
  const target = objectPath(key);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(body), cipher.final()]);
  const envelope = JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: encrypted.toString("base64") });
  await mkdir(dirname(target), { recursive: true, mode: 0o700 });
  const temporary = `${target}.${randomBytes(8).toString("hex")}.tmp`;
  await writeFile(temporary, envelope, { mode: 0o600 });
  await rename(temporary, target);
  return { sizeBytes: body.length, checksum: checksum(body) };
}

export async function getObject(key: string) {
  const envelope = JSON.parse(await readFile(objectPath(key), "utf8")) as { v: number; iv: string; tag: string; data: string };
  if (envelope.v !== 1 || !envelope.iv || !envelope.tag || !envelope.data) throw new Error("object_storage_corrupt");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(envelope.iv, "base64"));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const body = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
  if (body.length > maxObjectBytes) throw new Error("object_storage_corrupt");
  return body;
}

export async function removeObject(key: string) {
  await rm(objectPath(key), { force: true });
}
