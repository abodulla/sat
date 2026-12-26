import { displayDate } from "@/lib/client/format";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError, reject } from "@/lib/server/errors";
import { approvedRecord } from "@/lib/server/consent-links";
import { registerSchedule } from "@/lib/server/local-family-delivery";
import {
  kvGet,
  kvCompareAndSet,
  kvSetNX,
  storage,
  cloudProvider,
} from "@/lib/server/storage";
import { getWorkspace } from "@/lib/server/workspaces";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import {
  guardianPermissions,
  parentProgressSummary,
  type GuardianPermissions,
} from "@/lib/domain/consent-links";
import {
  boardView,
  dispatch,
  editBoard,
  type FamilyBoardData,
} from "@/lib/domain/family-board";

export const dynamic = "force-dynamic";
const denied = () => reject("Sharing changed. Reload family connections.", 403);
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const params = req.nextUrl.searchParams;
    const learner = params.get("learner") ?? "";
    const guardian = params.get("guardian") ?? "";
    const consent = params.get("consent") ?? "";
    const student = actor.role === "student";
    if (
      ![learner, guardian].every((id) => /^[a-f\d-]{36}$/i.test(id)) ||
      !(student
        ? actor.id === learner
        : actor.role === "parent" && actor.id === guardian)
    )
      return denied();
    async function grant() {
      const current = await approvedRecord("parent", learner, guardian);
      if (!current || current.updatedAt !== consent) return denied();
      return current;
    }
    const initial = await grant();
    const key = [
      "family-board:v1",
      learner,
      guardian,
      initial.requestedAt,
    ].join(":");
    const input = req.method === "POST" ? await body(req, 2048) : null;
    // Only the curated registry can supply dates. Never trust a target date
    // from a study plan or a client-supplied list.
    const dates = (
      (await kvGet<string[]>("verified-sat-dates:v1")) ?? []
    ).filter(
      (day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day,
    );
    const fresh = async () => {
      const current = await loggedInAccount();
      if (current?.id !== actor.id || current.role !== actor.role)
        return denied();
      return guardianPermissions(await grant());
    };
    if (
      !student &&
      input?.action === "preferences" &&
      cloudProvider === "local-file-dev"
    )
      await registerSchedule(storage, { learner, guardian });
    const board = await retryAtomicUpdate<FamilyBoardData, FamilyBoardData>(
      () => kvGet<FamilyBoardData>(key),
      async (old) => {
        const next = old ?? { revision: "new", outbox: [] };
        const allowed = await fresh();
        const now = Date.now();
        if (input)
          editBoard(
            next,
            input,
            student,
            allowed,
            consent,
            dates,
            now,
            randomUUID(),
          );
        const changed = !student && dispatch(next, allowed, now, dates);
        return { result: next, next: changed || input ? next : undefined };
      },
      (old, next) =>
        old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
    );
    let summary: ReturnType<typeof parentProgressSummary> | undefined;
    const allowed = guardianPermissions(initial);
    if (
      !student &&
      board.prefs?.weekly &&
      (allowed.scores || allowed.activity) &&
      board.outbox.some((n) => n.kind === "weekly")
    )
      summary = parentProgressSummary(await getWorkspace(learner));
    const live = await fresh();
    return json(
      boardView(
        board,
        student,
        live,
        consent,
        dates,
        Date.now(),
        digest(summary, live),
      ),
    );
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Family board unavailable. Try again.", 503);
  }
}
function digest(
  summary: ReturnType<typeof parentProgressSummary> | undefined,
  allowed: GuardianPermissions,
) {
  const lines: string[] = [];
  if (summary && allowed.activity) {
    const week = summary.practiceWeek;
    lines.push(
      week.sessions +
        " practice sessions, " +
        week.questions +
        " questions and " +
        week.minutes +
        " minutes in the last seven UTC days.",
    );
  }
  if (summary && allowed.scores)
    lines.push(
      summary.latestScore
        ? "Latest recorded score: " +
            summary.latestScore.score +
            " on " +
            displayDate(summary.latestScore.date) +
            "."
        : "No recorded scores yet.",
    );
  if (allowed.assignments) lines.push("Check shared deadlines in Assignments.");
  if (allowed.calendar)
    lines.push("Review the shared study calendar together.");
  if (allowed.attendance)
    lines.push("Attendance marks are available in the overview.");
  return lines.join(" ");
}
export { handle as GET, handle as POST };
