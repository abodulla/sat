import { constants } from "node:fs";
import { lstat, open, readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { localMailReaderAllowed } from "../lib/server/auth/local-email-runtime.mjs";

const messageFilename =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGE_BYTES = 64 * 1024;

async function effectiveEnvironment(root, environment) {
  const combined = { ...environment };
  // The same precedence as development env files. Only presence is relevant
  // for these fail-closed guards; unresolved variable expansions stay nonempty.
  for (const name of [
    ".env.development.local",
    ".env.local",
    ".env.development",
    ".env",
  ]) {
    let contents;
    try {
      contents = await readFile(join(root, name), "utf8");
    } catch (error) {
      if (error.code === "ENOENT") continue;
      throw error;
    }
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(
        /^\s*(?:export\s+)?([A-Z_][A-Z_0-9]*)\s*=\s*(.*?)\s*$/,
      );
      if (!match || combined[match[1]] !== undefined) continue;
      let value = match[2];
      if (value.startsWith('"') || value.startsWith("'")) {
        const quote = value[0];
        // A closing quote may be followed by whitespace and an inline comment.
        // Keep malformed values nonempty so guards fail closed.
        const quoted = value.match(
          quote === '"'
            ? /^"((?:\\.|[^"\\])*)"\s*(?:#.*)?$/
            : /^'([^']*)'\s*(?:#.*)?$/,
        );
        if (quoted) value = quoted[1];
      } else value = value.split("#", 1)[0].trim();
      combined[match[1]] = value;
    }
  }
  return combined;
}

async function privateDirectory(directory) {
  const details = await lstat(directory);
  if (
    !details.isDirectory() ||
    details.isSymbolicLink() ||
    (process.platform !== "win32" && (details.mode & 0o077) !== 0)
  )
    throw new Error(
      "Local mail must be read from a private directory on this computer.",
    );
}

/** Read only; does not consume links, create accounts, or change any records.
 * @param {{root?: string, email?: string, environment?: Record<string, string | undefined>, now?: number}} [options]
 */
export async function readLocalMail({
  root = process.cwd(),
  email,
  environment = process.env,
  now = Date.now(),
} = {}) {
  const env = await effectiveEnvironment(root, environment);
  if (!localMailReaderAllowed(env))
    throw new Error(
      "This command only reads private local development mail. It is unavailable with hosted, production, cloud-storage, or real mail-provider settings.",
    );
  const filter =
    email === undefined ? undefined : String(email).trim().toLowerCase();
  if (
    filter !== undefined &&
    (!emailPattern.test(filter) || filter.length > 180)
  )
    throw new Error(
      "Provide a valid local account email with --email=address.",
    );
  const parent = resolve(root, ".sat-studio-local");
  const directory = join(parent, "mail");
  try {
    await privateDirectory(parent);
    await privateDirectory(directory);
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const messages = [];
  for (const name of await readdir(directory)) {
    if (!messageFilename.test(name)) continue;
    const file = join(directory, name);
    const details = await lstat(file);
    if (
      !details.isFile() ||
      details.isSymbolicLink() ||
      details.size > MAX_MESSAGE_BYTES ||
      (process.platform !== "win32" && (details.mode & 0o077) !== 0)
    )
      throw new Error(
        "The local mailbox contains a message that cannot be read safely.",
      );
    const handle = await open(
      file,
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
    );
    let record;
    try {
      record = JSON.parse(await handle.readFile("utf8"));
    } finally {
      await handle.close();
    }
    if (
      record?.version !== 1 ||
      record.delivery !== "local-outbox" ||
      record.id + ".json" !== name ||
      !["verification", "password-reset", "invitation"].includes(
        record.purpose,
      ) ||
      ![
        record.from,
        record.to,
        record.subject,
        record.text,
        record.createdAt,
        record.expiresAt,
      ].every((value) => typeof value === "string") ||
      !Number.isFinite(Date.parse(record.createdAt)) ||
      !Number.isFinite(Date.parse(record.expiresAt))
    )
      throw new Error("The local mailbox contains an unreadable message.");
    if (
      Date.parse(record.expiresAt) <= now ||
      (filter && record.to.toLowerCase() !== filter)
    )
      continue;
    messages.push(record);
  }
  return messages
    .sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
    )
    .slice(0, 20);
}

const invoked =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  try {
    const args = process.argv.slice(2);
    let email;
    if (args.length === 1 && args[0].startsWith("--email="))
      email = args[0].slice(8);
    else if (args.length === 2 && args[0] === "--email") email = args[1];
    else if (args.length !== 0)
      throw new Error("Usage: npm run mail:local -- [--email=address]");
    const messages = await readLocalMail({ email });
    process.stdout.write(
      "SAT Studio local development mailbox. No email was sent to an external inbox.\n",
    );
    if (!messages.length)
      process.stdout.write(
        "No unexpired local messages match. Request a new link from the app if needed.\n",
      );
    // This explicit owner command is the only place message contents are
    // printed. Strip terminal control sequences from locally stored text.
    const plain = (value) =>
      value.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
    for (const message of messages)
      process.stdout.write(
        `\n${plain(message.subject)}\nTo: ${plain(message.to)}\nSaved: ${plain(message.createdAt)}\nExpires: ${plain(message.expiresAt)}\n${plain(message.text)}\n`,
      );
  } catch {
    // Do not print arbitrary parsing/filesystem errors or partial mail data.
    process.stderr.write(
      "Local mail could not be read. Use this command from the local project with private mailbox files and no hosted/cloud/provider settings. Usage: npm run mail:local -- [--email=address]\n",
    );
    process.exitCode = 1;
  }
}
