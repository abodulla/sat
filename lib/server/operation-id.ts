import { createHash, randomUUID } from "node:crypto";
import { ApplicationError } from "./errors.ts";

// Derive a stable, instructor-scoped identity for retries of the same form.
// Clients cannot select an existing room or assignment ID.
export function operationId(scope: string, operation: unknown) {
  if (operation === undefined) return randomUUID();
  if (typeof operation !== "string" || !/^[0-9a-f-]{36}$/i.test(operation))
    throw new ApplicationError("Invalid draft identifier.", 400);
  return createHash("sha256")
    .update(scope + ":" + operation)
    .digest("hex")
    .slice(0, 32)
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12})$/, "$1-$2-4$3-8$4-$5");
}
