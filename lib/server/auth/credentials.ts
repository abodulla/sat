import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
const derivePasswordKey = promisify(scrypt);
export function randomId() {
  return randomUUID();
}
export function hashToken(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export async function makePasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = (await derivePasswordKey(password, salt, 64)) as Buffer;
  return `${salt}:${digest.toString("hex")}`;
}
export async function checkPassword(password: string, hash: string) {
  if (typeof hash !== "string") return false;
  const [salt, digest, extra] = hash.split(":");
  if (!salt || !digest || !/^[0-9a-f]{128}$/i.test(digest) || extra !== undefined)
    return false;
  try {
    const actual = (await derivePasswordKey(password, salt, 64)) as Buffer;
    return timingSafeEqual(Buffer.from(digest, "hex"), actual);
  } catch {
    return false;
  }
}
