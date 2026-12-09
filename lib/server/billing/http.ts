import type { NextRequest } from "next/server";
import { body, fail } from "../../http";
import { ApplicationError } from "../errors";

export async function billingBody(req: NextRequest, maxBytes = 8192) {
  try {
    return await body(req, maxBytes);
  } catch {
    throw new ApplicationError(
      "Enter a valid payment request within the allowed size.",
      400,
    );
  }
}

export function billingFailure(error: unknown) {
  if (error instanceof ApplicationError)
    return fail(error.message, error.status);
  // Storage, credentials and provider response contents never enter the HTTP error body.
  return fail(
    "The payment service is temporarily unavailable. Refresh the saved order before trying again.",
    503,
  );
}
