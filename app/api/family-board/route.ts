import { displayDate } from "@/lib/client/format";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError, reject } from "@/lib/server/errors";
import { approvedRecord } from "@/lib/server/consent-links";
import { reviewedSatDates } from "@/lib/server/reviewed-sat-dates";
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
  reconcileBoard,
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
    const activityEpoch = initial.activityEpoch ?? initial.requestedAt;
    const fresh = async () => {
      const current = await loggedInAccount();
      if (current?.id !== actor.id || current.role !== actor.role)
        return denied();
      return guardianPermissions(await grant());
    };
    if (params.get("summary") === "1") {
      if (student || input) return denied();
      const allowed = guardianPermissions(initial);
      const summary = allowed.scores || allowed.activity
        ? parentProgressSummary(await getWorkspace(learner))
        : undefined;
      return json({ summary: digest(summary, await fresh()) });
    }
    if (
      !student &&
      input?.action === "preferences" &&
      cloudProvider === "local-file-dev"
    )
      await registerSchedule(storage, { learner, guardian });
    const board = await retryAtomicUpdate<FamilyBoardData, FamilyBoardData>(
      () => kvGet<FamilyBoardData>(key),
      async (old) => {
        const next = old ?? { revision: "new", outbox: [], calendarEpoch: initial.calendarEpoch };
        const reviews = await reviewedSatDates(storage);
        const dates = [...reviews.keys()];
        const allowed = await fresh();
        const now = Date.now();
        const withdrawn = reconcileBoard(next, allowed, initial.calendarEpoch, reviews, randomUUID());
        if (input)
          editBoard(
            next,
            input,
            student,
            allowed,
            activityEpoch,
            dates,
            now,
            randomUUID(),
            reviews,
          );
        const changed = !student && dispatch(next, allowed, now, dates);
        return { result: next, next: changed || withdrawn || input ? next : undefined };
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
    // A registry withdrawal can race a long summary read just like revocation.
    const reviews = await reviewedSatDates(storage);
    if (board.exam && (await kvGet<FamilyBoardData>(key))?.revision !== board.revision)
      reject("The exam or preferences changed. Reload family updates.", 409);
    const live = await fresh();
    if (reconcileBoard(board, live, initial.calendarEpoch, reviews, randomUUID()))
      reject("Exam sharing changed. Reload family updates.", 409);
    return json(
      boardView(
        board,
        student,
        live,
        activityEpoch,
        [...reviews.keys()],
        Date.now(),
        digest(summary, live),
        reviews,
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
