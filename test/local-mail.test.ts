import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmod,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  writeLocalMail,
  type LocalMailRecord,
} from "../lib/server/auth/local-mail.ts";
import { readLocalMail } from "../scripts/local-mail.mjs";

const sender = "SAT Studio local development <local@example.test>";
const message = {
  to: "student@example.test",
  subject: "Verify your SAT Studio email",
  text: "Open http://localhost:3147/?entry=verify#token=isolated-unit-test-token",
  html: "<p>This HTML must not be rendered by the reader.</p>",
};
const cli = resolve("scripts/local-mail.mjs");
const environment = { NODE_ENV: "development" } as const;
const launch = (
  root: string,
  args: string[] = [],
  extra: Record<string, string> = {},
) =>
  spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      NODE_ENV: "development",
      ...extra,
    },
  });

test("local delivery writes private messages with purpose-specific expiry and no HTML", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-"));
  try {
    const now = Date.now();
    await writeLocalMail(sender, message, "verification", {
      root,
      now: () => now,
    });
    await writeLocalMail(
      sender,
      { ...message, to: "other@example.test" },
      "password-reset",
      { root, now: () => now + 1 },
    );
    const parent = join(root, ".sat-studio-local");
    const directory = join(parent, "mail");
    const names = await readdir(directory);
    assert.equal(names.length, 2);
    assert.ok(names.every((name) => /^[0-9a-f-]{36}\.json$/.test(name)));
    const records = await Promise.all(
      names.map(
        async (name) =>
          JSON.parse(
            await readFile(join(directory, name), "utf8"),
          ) as LocalMailRecord,
      ),
    );
    for (const record of records) {
      assert.equal(record.delivery, "local-outbox");
      assert.equal(record.text, message.text);
      assert.equal("html" in record, false);
      assert.equal(
        Date.parse(record.expiresAt) - Date.parse(record.createdAt),
        record.purpose === "verification" ? 86400000 : 900000,
      );
    }
    if (process.platform !== "win32") {
      assert.equal((await lstat(parent)).mode & 0o777, 0o700);
      assert.equal((await lstat(directory)).mode & 0o777, 0o700);
      for (const name of names)
        assert.equal((await lstat(join(directory, name))).mode & 0o777, 0o600);
    }
    const filtered = await readLocalMail({
      root,
      environment,
      email: " STUDENT@example.test ",
      now,
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].to, message.to);
    const unexpired = await readLocalMail({
      root,
      environment,
      now: now + 900002,
    });
    assert.equal(unexpired.length, 1);
    assert.equal(unexpired[0].purpose, "verification");
    assert.equal(
      (await readdir(directory)).length,
      2,
      "Reading never deletes or consumes messages.",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("machine-owner CLI filters mail and prints the real local fragment link", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-cli-"));
  try {
    await writeLocalMail(sender, message, "verification", { root });
    await writeLocalMail(
      sender,
      {
        ...message,
        to: "private-other@example.test",
        text: "Other private message",
      },
      "verification",
      { root },
    );
    const result = launch(root, ["--email=student@example.test"]);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /No email was sent to an external inbox/);
    assert.ok(result.stdout.includes(message.text));
    assert.ok(!result.stdout.includes("private-other@example.test"));
    assert.ok(!result.stdout.includes("Other private message"));
    assert.match(
      launch(root, ["--email", "missing@example.test"]).stdout,
      /No unexpired local messages/,
    );
    assert.notEqual(launch(root, ["--email=invalid"]).status, 0);
    assert.notEqual(launch(root, [], { NODE_ENV: "production" }).status, 0);
    assert.notEqual(launch(root, [], { VERCEL: "1" }).status, 0);
    assert.notEqual(
      launch(root, [], { UPSTASH_REDIS_REST_URL: "https://redis.example.test" })
        .status,
      0,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("CLI honors development env precedence and quoted empty settings with inline comments", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-env-"));
  try {
    await writeLocalMail(sender, message, "verification", { root });
    await writeFile(
      join(root, ".env.local"),
      "RESEND_API_KEY=\"\" # intentionally unset\nSAT_RESET_EMAIL_FROM='' # intentionally unset\nUPSTASH_REDIS_REST_URL= # local only\n",
    );
    assert.equal(launch(root).status, 0);
    await writeFile(
      join(root, ".env.development.local"),
      "BLOB_READ_WRITE_TOKEN=fixture-cloud-token\n",
    );
    const blocked = launch(root);
    assert.notEqual(blocked.status, 0);
    assert.equal(blocked.stdout, "");
    assert.ok(!blocked.stderr.includes("fixture-cloud-token"));
    await assert.rejects(
      () => readLocalMail({ root, environment }),
      /private local development/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("CLI removes C0, DEL, and C1 terminal controls from explicit mail output", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-terminal-"));
  try {
    await writeLocalMail(
      sender,
      {
        ...message,
        to: "student\u009b@example.test",
        text: message.text + "\u001b\u007f\u009b\u009d",
      },
      "verification",
      { root },
    );
    const result = launch(root);
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(
      result.stdout,
      /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("mail expiry cleanup cannot delete account records or unrecognized files", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-expiry-"));
  try {
    const now = Date.now();
    await writeLocalMail(sender, message, "password-reset", {
      root,
      now: () => now,
    });
    const parent = join(root, ".sat-studio-local");
    const directory = join(parent, "mail");
    const account = join(parent, "existing-account.json");
    const unknown = join(directory, "owner-notes.txt");
    await writeFile(account, "existing private account record", {
      mode: 0o600,
    });
    await writeFile(unknown, "retain owner notes", { mode: 0o600 });
    await writeLocalMail(sender, message, "verification", {
      root,
      now: () => now + 900001,
    });
    assert.equal(
      await readFile(account, "utf8"),
      "existing private account record",
    );
    assert.equal(await readFile(unknown, "utf8"), "retain owner notes");
    const records = (await readdir(directory)).filter((name) =>
      name.endsWith(".json"),
    );
    assert.equal(records.length, 1);
    assert.equal(
      (
        JSON.parse(
          await readFile(join(directory, records[0]), "utf8"),
        ) as LocalMailRecord
      ).purpose,
      "verification",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("outbox failure is sanitized and cannot overwrite a preexisting path", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-fault-"));
  try {
    const existing = join(root, ".sat-studio-local");
    await writeFile(existing, "keep existing data", { mode: 0o600 });
    await assert.rejects(
      () => writeLocalMail(sender, message, "verification", { root }),
      (error) =>
        error instanceof Error &&
        error.message === "Local development mail could not be saved.",
    );
    assert.equal(await readFile(existing, "utf8"), "keep existing data");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test(
  "spool and reader refuse symlinked or nonprivate mailbox paths",
  { skip: process.platform === "win32" },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "sat-local-mail-links-"));
    const elsewhere = await mkdtemp(
      join(tmpdir(), "sat-local-mail-elsewhere-"),
    );
    try {
      await symlink(elsewhere, join(root, ".sat-studio-local"), "dir");
      await assert.rejects(
        () => writeLocalMail(sender, message, "verification", { root }),
        /could not be saved/,
      );
      await assert.rejects(
        () => readLocalMail({ root, environment }),
        /private directory/,
      );
      assert.deepEqual(await readdir(elsewhere), []);
      await rm(join(root, ".sat-studio-local"));
      await mkdir(join(root, ".sat-studio-local"), { mode: 0o700 });
      await chmod(join(root, ".sat-studio-local"), 0o755);
      await assert.rejects(
        () => writeLocalMail(sender, message, "verification", { root }),
        /could not be saved/,
      );
      await assert.rejects(
        () => readLocalMail({ root, environment }),
        /private directory/,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(elsewhere, { recursive: true, force: true });
    }
  },
);

test("oversized messages are rejected without leaving partial mail", async () => {
  const root = await mkdtemp(join(tmpdir(), "sat-local-mail-size-"));
  try {
    await assert.rejects(
      () =>
        writeLocalMail(
          sender,
          { ...message, text: "x".repeat(70000) },
          "verification",
          { root },
        ),
      /could not be saved/,
    );
    assert.deepEqual(
      await readdir(join(root, ".sat-studio-local", "mail")),
      [],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
