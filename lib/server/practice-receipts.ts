import "server-only";
import { kvGet } from "./storage";
import { hashToken } from "./auth/credentials";
import { ApplicationError } from "./errors";
import type { PracticeRecord } from "../domain/types";

export const practiceReceiptKey = (account: string, id: string) =>
  "practice-grade:" + account + ":" + id;
type Receipt = {
  reflections?: PracticeRecord["reflections"];
  ready: boolean;
  fingerprint: string;
  submittedAt?: number;
};

function sameConfidence(a: Receipt["reflections"], b: Receipt["reflections"]) {
  return [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])]
    .every(id => a?.[id]?.confidence === b?.[id]?.confidence);
}

/** Personal imports can predate grading receipts. A grade still on file,
 * however, must never be backdated or have its guesses erased by a stale tab.
 * Only read receipts for new or edited items, in bounded batches. */
export async function verifyPracticeChanges(
  account: string,
  previous: PracticeRecord[],
  next: PracticeRecord[],
) {
  const existing = new Map(previous.map((row) => [row.id, row]));
  // A saved answer cannot gain or lose confidence even after the grading
  // receipt expires. Old imports with no confidence stay in the unknown group.
  for (const row of next) {
    const before = existing.get(row.id);
    if (before && !sameConfidence(before.reflections, row.reflections))
      throw new ApplicationError("Confidence is locked after feedback.", 409);
  }
  const changed = next.filter(
    (row) =>
      /^[a-f0-9-]{36}$/i.test(row.id) &&
      JSON.stringify(existing.get(row.id)) !== JSON.stringify(row),
  );
  for (let offset = 0; offset < changed.length; offset += 8) {
    await Promise.all(
      changed.slice(offset, offset + 8).map(async (row) => {
        const receipt = await kvGet<Receipt>(
          practiceReceiptKey(account, row.id),
        );
        if (!receipt) return;
        if (
          !receipt.ready ||
          !sameConfidence(receipt.reflections, row.reflections) ||
          !Array.isArray(row.review) ||
          (receipt.submittedAt !== undefined &&
            Date.parse(row.date) !== receipt.submittedAt) ||
          (receipt.reflections !== undefined &&
            (JSON.stringify(receipt.reflections) !==
              JSON.stringify(row.reflections) ||
              row.questionIds.length !== row.review.length ||
              row.review.some(
                (item, index) =>
                  item.id !== row.questionIds[index] ||
                  (row.answers[item.id] ?? -1) !== item.selected,
              ))) ||
          receipt.fingerprint !== hashToken(JSON.stringify(row.review)) ||
          row.correct !== row.review.filter((q) => q.isCorrect).length ||
          row.total !== row.review.length
        )
          throw new ApplicationError(
            "This practice result differs from the confirmed grade. Reload before saving.",
            409,
          );
      }),
    );
  }
}
