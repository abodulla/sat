import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import type { EmailMessage, EmailPurpose } from "./email-delivery.ts";

const messageFilename =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/i;
const MAX_MESSAGES = 100;
const MAX_MESSAGE_BYTES = 64 * 1024;

export type LocalMailRecord = {
  version: 1;
  id: string;
  delivery: "local-outbox";
  purpose: EmailPurpose;
  createdAt: string;
  expiresAt: string;
  from: string;
  to: string;
  subject: string;
  text: string;
};

async function privateDirectory(directory: string) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const details = await lstat(directory);
  if (
    !details.isDirectory() ||
    details.isSymbolicLink() ||
    (process.platform !== "win32" && (details.mode & 0o077) !== 0)
  )
    throw new Error("Local development mail requires a private directory.");
}

/**
 * Local delivery is a private message copy, separate from hashed auth records.
 * Only the explicit machine-owner CLI reads bearer links. Never log this data
 * or expose a mailbox HTTP route. Call only after the local email policy passes.
 */
export async function writeLocalMail(
  from: string,
  message: EmailMessage,
  purpose: EmailPurpose,
  options: { root?: string; now?: () => number } = {},
): Promise<void> {
  const now = (options.now ?? Date.now)();
  const root = resolve(options.root ?? process.cwd(), ".sat-studio-local");
  const directory = join(root, "mail");
  let temporary: string | undefined;
  try {
    await privateDirectory(root);
    await privateDirectory(directory);
    let count = 0;
    for (const name of await readdir(directory)) {
      if (!messageFilename.test(name)) continue;
      const file = join(directory, name);
      const details = await lstat(file);
      if (!details.isFile() || details.isSymbolicLink())
        throw new Error("Invalid local mail file.");
      // Only expire records created by this transport. Other local account
      // data and unrecognized files are never touched.
      let expired = false;
      if (details.size <= MAX_MESSAGE_BYTES) {
        try {
          const record = JSON.parse(
            await readFile(file, "utf8"),
          ) as Partial<LocalMailRecord>;
          expired =
            record.version === 1 &&
            record.delivery === "local-outbox" &&
            record.id + ".json" === name &&
            typeof record.expiresAt === "string" &&
            Number.isFinite(Date.parse(record.expiresAt)) &&
            Date.parse(record.expiresAt) <= now;
        } catch {
          /* Retain malformed messages for the machine owner to inspect. */
        }
      }
      if (expired)
        await unlink(file).catch((error) => {
          if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        });
      else count += 1;
    }
    if (count >= MAX_MESSAGES)
      throw new Error("Local development mailbox is full.");
    const id = randomUUID();
    const record: LocalMailRecord = {
      version: 1,
      id,
      delivery: "local-outbox",
      purpose,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(
        now + (purpose === "password-reset" ? 15 * 60 : 24 * 60 * 60) * 1000,
      ).toISOString(),
      from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    };
    const contents = JSON.stringify(record, null, 2) + "\n";
    if (Buffer.byteLength(contents) > MAX_MESSAGE_BYTES)
      throw new Error("Local development mail is too large.");
    temporary = join(directory, "." + id + ".tmp");
    await writeFile(temporary, contents, { flag: "wx", mode: 0o600 });
    await rename(temporary, join(directory, id + ".json"));
    temporary = undefined;
  } catch {
    // Filesystem errors can expose paths and message details; callers only get
    // this safe diagnostic. A failed write is never reported as delivery.
    throw new Error("Local development mail could not be saved.");
  } finally {
    if (temporary) await unlink(temporary).catch(() => {});
  }
}
