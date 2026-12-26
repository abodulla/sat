import { setTimeout as delay } from "node:timers/promises";
import { LocalFileStore } from "../lib/server/storage/local-file.ts";
import { localMailReaderAllowed } from "../lib/server/auth/local-email-runtime.mjs";
import { deliverDue } from "../lib/server/local-family-delivery.ts";

if (!localMailReaderAllowed(process.env))
  throw Error("Family delivery requires local development storage.");
const store = new LocalFileStore();
const watch = process.argv.includes("--watch");
do {
  const { delivered, failed } = await deliverDue(store);
  console.log("Local family boards updated", delivered, "failed", failed);
  if (!watch) {
    if (failed) process.exitCode = 1;
    break;
  }
  await delay(60000);
} while (watch);
