import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
export function randomId() {
  return randomUUID();
}
export function hashToken(value: string) {
  return createHash("sha256").update(value).digest("hex");
}
export function makePasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function checkPassword(password: string, hash: string) {
  try {
    const [salt, digest] = hash.split(":");
    const expected = Buffer.from(digest, "hex"),
      actual = scryptSync(password, salt, 64);
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  } catch {
    return false;
  }
}
