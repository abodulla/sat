import "server-only";
import { randomUUID } from "node:crypto";
import type { Account } from "./auth/accounts";
import { resolvedAccountRole } from "./auth/accounts";
import { loggedInAccount } from "./auth/sessions";
import { isPrimaryAdminId } from "../domain/admin-access";
import { classroomRole } from "./classroom-access";
import { editClassroom } from "../classrooms";
import type { Classroom } from "../academy";
import type { Data } from "../domain/types";
import type {
  Answer,
  Board,
  Ledger,
  Dispute,
  ReviewEvent,
  Correction,
  Preview,
} from "../domain/academic-review";
import { noteChange } from "../domain/teaching";
import { releasedWork } from "../domain/teaching-evidence";
import { miniHolds } from "./active-mini-exams";

import { retryAtomicUpdate } from "../domain/atomic-update";
import { workspaceRevision as digest } from "../domain/workspace-revisions";
import { questionVersion } from "./academic-version";
import { prepare, project } from "./academic-calculation";
import { bindImpact, updateGrade } from "./academic-impact";
import { monthlyImpact } from "./monthly-reports";
import { hasApprovedCenterConsent } from "./consent-links";
import { canReport } from "../domain/center-management";
import { centerRoomSummary } from "../domain/consent-summaries";
import { ledgerKey } from "./academic-records";
import { practiceReceiptKey } from "./practice-receipts";
import { kvGet, kvCompareAndSet, kvSetNX } from "./storage";
import { examHistory } from "./exam-history";
import { emptyData } from "../core";
import { ApplicationError, reject } from "./errors";

type Room = Classroom & { academic?: Ledger };
type Input = Record<string, unknown>;
const registry = "academic-inbox:v1";
const deny = () => reject("Academic review access is unavailable.", 403);
const isolated = () =>
  process.env.SAT_ACADEMIC_COPY === "isolated-http-fixture" &&
  /^http:\/\/127\.0\.0\.1:\d+$/.test(
    process.env.UPSTASH_REDIS_REST_URL ?? "",
  ) &&
  !process.env.VERCEL;
const blank = (): Ledger => ({ cases: [], corrections: [] });

async function current(actor: Account) {
  const fresh = await loggedInAccount();
  if (!fresh || fresh.id !== actor.id || fresh.role !== actor.role) deny();
}
function text(x: unknown) {
  if (typeof x !== "string" || x.trim().length < 4 || x.length > 300)
    reject("Use 4 to 300 characters for each explanation.");
  return x.trim();
}

async function scopes(actor: Account) {
  if (actor.role === "admin") {
    if (
      !isPrimaryAdminId(
        actor.id,
        process.env.SAT_ADMIN_ACCOUNT_IDS,
        process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
      )
    )
      return deny();
    const accounts = (await kvGet<string[]>(registry)) ?? [];
    return accounts.map((id) => ({
      id: digest(["inbox", id]),
      name: "Personal review · " + digest(id).slice(0, 8),
      learner: id,
    }));
  }
  if (actor.role !== "student" && actor.role !== "instructor") return deny();
  const ids = (await kvGet<string[]>("academy-index:" + actor.id)) ?? [];
  const rooms = await Promise.all(
    ids.map((id) => kvGet<Room>("academy-room:" + id)),
  );
  return [
    ...(actor.role === "student"
      ? [{ id: "personal", name: "Practice and exams", learner: actor.id }]
      : []),
    ...rooms.flatMap((room) =>
      room && classroomRole(room, actor)
        ? [{ id: room.id, name: room.name, learner: "" }]
        : [],
    ),
  ];
}

function classroomRows(room: Room, actor: Account): Answer[] {
  if (!classroomRole(room, actor)) deny();
  const rows: Answer[] = [];
  for (const s of releasedWork(room)) {
    if (actor.role === "student" && s.studentId !== actor.id) continue;
    for (const item of s.review)
      rows.push({
        source: "classroom",
        assignment: s.assignmentId,
        attempt: s.id,
        date: s.submittedAt,
        item,
        version: questionVersion(item),
        score: s.correct,
        total: s.total,
      });
  }
  return rows;
}

async function personalRows(id: string, ledger: Ledger, onSubmit?: unknown) {
  const owner = await kvGet<Account>("user:" + id);
  if (
    !owner ||
    owner.suspended ||
    owner.deletedAt ||
    (await resolvedAccountRole(owner)) !== "student"
  )
    return deny();
  const original = (await kvGet<Data>("workspace:" + id)) ?? emptyData();
  if (original.activeExam || (await miniHolds.questions(id)).size)
    reject("Finish your active exam before reviewing answers.", 409);
  // Read the existing index only. Preview must never repair indexes or archive work.
  const raw = { ...original, mockExams: await examHistory.all(id) };
  const data = project(raw, ledger.corrections);
  const rows: Answer[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.practices.length; i += 10) {
    const verified = await Promise.all(
      raw.practices.slice(i, i + 10).map(async (p) => {
        if (!p.review?.length || !/^[a-f\d-]{36}$/i.test(p.id)) return false;
        const receipt = await kvGet<{
          ready: boolean;
          fingerprint: string;
          submittedAt: number;
        }>(practiceReceiptKey(id, p.id));
        const proof = receipt ?? ledger.receipts?.[p.id];
        if (
          !proof ||
          (receipt && !receipt.ready) ||
          proof.fingerprint !== digest(p.review) ||
          proof.submittedAt !== Date.parse(p.date)
        )
          return false;
        if (onSubmit === p.id) {
          (ledger.receipts ??= {})[p.id] = {
            fingerprint: proof.fingerprint,
            submittedAt: proof.submittedAt,
          };
        }
        return true;
      }),
    );
    verified.forEach((ok, k) => {
      const p = data.practices[i + k];
      if (!ok || seen.has(p.id)) return;
      seen.add(p.id);
      for (const item of p.review ?? [])
        rows.push({
          source: "practice",
          attempt: p.id,
          date: p.date,
          item,
          version: questionVersion(item),
          score: p.correct,
          total: p.total,
        });
    });
  }
  for (const exam of data.mockExams ?? []) {
    if (!(await examHistory.certified(id, exam.id))) continue;
    for (const item of exam.modules.flatMap((m) => m.review))
      rows.push({
        source: "exam",
        attempt: exam.id,
        date: exam.completedAt,
        item,
        version: questionVersion(item),
        score: exam.correct,
        total: exam.total,
      });
  }
  return { rows, data };
}

function materialize(room: Room, revision: Correction) {
  for (const row of revision.impacts) {
    const submission = room.submissions.find((s) => s.id === row.attempt)!;
    noteChange(
      room,
      revision.by,
      "Key revision",
      row.attempt + "/" + row.item.id,
      revision.reason,
      String(row.score),
      String(row.after),
    );
    Object.assign(submission, updateGrade(submission, row));
  }
}

function visible(ledger: Ledger, rows: Answer[], actor: Account) {
  return ledger.cases.filter(
    (c) =>
      (actor.role !== "student" || c.student === actor.id) &&
      rows.some(
        (r) =>
          r.attempt === c.answer.attempt &&
          r.source === c.answer.source &&
          r.date === c.answer.date &&
          r.item.id === c.answer.item.id,
      ),
  );
}
// The owner can flag a released answer, but cannot initiate and decide a
// correction alone. Include pending cases from before learner confirmation.
function awaitingLearner(c: Dispute) {
  return (
    ["submitted", "assigned", "accepted"].includes(c.history.at(-1)!.state) &&
    !c.history.some((e) => e.state === "submitted" && e.by === c.student)
  );
}
type Result = {
  preview?: Preview;
  id?: string;
  revision?: number;
  changed: boolean;
};
async function change(
  actor: Account,
  input: Input,
  rows: Answer[],
  ledger: Ledger,
  room?: Room,
  data?: Data,
): Promise<Result> {
  const reviewer = actor.role !== "student";
  const action = input.action;
  const at = new Date().toISOString();
  const event = (state: ReviewEvent["state"], reason: string): ReviewEvent => ({
    by: actor.id,
    state,
    at,
    reason,
  });
  if (action === "submit") {
    if (actor.role === "admin") return deny();
    const answer = rows.find(
      (r) =>
        r.attempt === input.attempt &&
        r.version === input.version &&
        r.source === input.source,
    );
    if (!answer) return deny();
    const student =
      room?.submissions.find((s) => s.id === answer.attempt)?.studentId ??
      actor.id;
    if (
      ledger.cases.some(
        (c) =>
          c.answer.attempt === answer.attempt &&
          c.answer.version === answer.version &&
          ["submitted", "assigned", "accepted"].includes(
            c.history.at(-1)!.state,
          ),
      )
    )
      reject("This answer already has an open dispute.", 409);
    const c: Dispute = {
      id: randomUUID(),
      student,
      answer,
      evidence: text(input.evidence),
      history: [event("submitted", text(input.reason))],
    };
    ledger.cases.push(c);
    return { changed: true, id: c.id };
  }
  const c = visible(ledger, rows, actor).find((x) => x.id === input.dispute);
  if (!c) return deny();
  if (room && awaitingLearner(c)) {
    if (reviewer || actor.id !== c.student) return deny();
    if (action !== "join" && action !== "decline") return deny();
    if (
      !rows.some(
        (r) => r.attempt === c.answer.attempt && r.version === c.answer.version,
      )
    )
      reject("The answer changed. Refresh the review first.", 409);
    delete c.reviewer;
    c.history.push(
      action === "join"
        ? event("submitted", "Learner requested an answer review.")
        : event("rejected", "Learner declined an answer review."),
    );
    return { changed: true, id: c.id };
  }
  if (!reviewer || c.student === actor.id) return deny();
  const state = c.history.at(-1)!.state;
  if (action === "assign" && state === "submitted") {
    c.reviewer = actor.id;
    c.history.push(
      event("assigned", room ? "Classroom owner" : "Primary academic reviewer"),
    );
    return { changed: true, id: c.id };
  }
  if (c.reviewer !== actor.id) return deny();
  if ((action === "accept" || action === "reject") && state === "assigned") {
    c.history.push(
      event(action === "accept" ? "accepted" : "rejected", text(input.reason)),
    );
    return { changed: true, id: c.id };
  }
  if (action !== "preview" && action !== "approve")
    reject("Refresh the review before deciding.", 409);
  const reverseOf =
    typeof input.reverseOf === "string" ? input.reverseOf : undefined;
  if (reverseOf && !isolated()) return deny();
  const reason = text(input.reason);
  const key = typeof input.key === "string" ? input.key.trim() : "";
  if (action === "approve") {
    if (input.confirm !== true || typeof input.token !== "string")
      reject("Approve the exact preview.", 428);
    const prior = ledger.corrections.find(
      (r) => r.id === input.token && r.dispute === c.id && r.by === actor.id,
    );
    if (prior) {
      if (
        prior.reason !== reason ||
        prior.reverseOf !== reverseOf ||
        (!reverseOf &&
          String(
            prior.impacts[0].updated.numericAnswer ??
              prior.impacts[0].updated.correct,
          ) !== key)
      )
        reject("The request differs from the approved revision.", 409);
      return { changed: false, revision: prior.revision };
    }
  }
  const { preview: draft, impacts } = prepare(
    rows,
    ledger,
    c.id,
    actor.id,
    reason,
    key,
    reverseOf,
  );

  const record: Correction = {
    id: draft.token,
    dispute: c.id,
    at,
    by: actor.id,
    reason,
    revision: draft.revision,
    reverseOf,
    impacts,
  };
  const learners = room
    ? room.submissions
        .filter((s) => impacts.some((i) => i.attempt === s.id))
        .map((s) => s.studentId)
    : [c.student];
  const monthly = await monthlyImpact(
    learners,
    room?.id ?? "personal",
    c.answer.assignment ?? "",
    impacts,
  );
  const centerId = room?.centerManagement?.centerId;
  const center = !!(
    room &&
    centerId &&
    canReport(room, centerId) &&
    (await hasApprovedCenterConsent(centerId, room.teacherId)) &&
    centerRoomSummary(room, room.teacherName).performance
  );
  const preview = bindImpact(rows, record, draft, {
    room,
    data,
    monthly,
    center,
  });
  if (action === "preview") {
    await current(actor);
    return { changed: false, preview };
  }
  if (preview.token !== input.token)
    reject("Evidence or proposed changes are stale. Preview again.", 409);
  record.id = preview.token;
  ledger.corrections.push(record);
  c.history.push(event(reverseOf ? "reversed" : "applied", reason));
  if (room) materialize(room, record);
  return { changed: true, revision: record.revision };
}

export async function academicReview(
  actor: Account,
  input: Input,
): Promise<Board | Result> {
  if (actor.role === "student" && (await miniHolds.questions(actor.id)).size)
    reject("Finish your mini exam before reviewing answers.", 409);
  const available = await scopes(actor);
  const choices = available.map(({ id, name }) => ({ id, name }));
  const scope = input.scope
    ? available.find((x) => x.id === input.scope)
    : available[0];
  const reviewer = actor.role !== "student";
  const board = (ledger: Ledger, rows: Answer[]): Board => {
    const list = visible(ledger, rows, actor);
    return {
      scopes: choices,
      scope: scope?.id ?? "",
      reviewer,
      isolated: reviewer && isolated(),
      choices: actor.role === "admin" ? [] : rows,
      cases: list.map((c) => ({
        id: c.id,
        answer: c.answer,
        evidence: c.evidence,
        mine: c.reviewer === actor.id,
        awaitingLearner: awaitingLearner(c),
        history: c.history.map((e) => ({
          ...e,
          by:
            e.by === actor.id
              ? "You"
              : e.by === c.student
                ? "Learner"
                : "Reviewer",
        })),
      })),
      revisions: ledger.corrections
        .filter((r) => list.some((c) => c.id === r.dispute))
        .map(({ id, dispute, revision, reason, at }) => ({
          id,
          dispute,
          revision,
          reason: reviewer ? reason : "Academic revision",
          at,
        })),
    };
  };
  if (!scope) {
    if (input.scope || input.action) return deny();
    return board(blank(), []);
  }
  const id = scope.learner;
  if (input.action && !input.scope && actor.role !== "student") return deny();
  if (!input.action) {
    let result: Board;
    if (id) {
      const ledger = (await kvGet<Ledger>(ledgerKey(id))) ?? blank();
      try {
        result = board(ledger, (await personalRows(id, ledger)).rows);
      } catch (error) {
        // An unavailable learner must not block the rest of the review queue.
        if (
          actor.role !== "admin" ||
          !(error instanceof ApplicationError) ||
          ![403, 409].includes(error.status)
        )
          throw error;
        result = { ...board(blank(), []), unavailable: true };
      }
    } else {
      const room = await kvGet<Room>("academy-room:" + scope.id);
      if (!room) return deny();
      result = board(room.academic ?? blank(), classroomRows(room, actor));
    }
    await current(actor);
    return result;
  }
  if (!id)
    return editClassroom<Result>(
      scope.id,
      async (room: Room) => {
        const ledger = (room.academic ??= blank());
        const result = await change(
          actor,
          input,
          classroomRows(room, actor),
          ledger,
          room,
        );
        return { result, changed: result.changed };
      },
      () => current(actor),
    );
  const key = ledgerKey(id);
  return retryAtomicUpdate<Ledger, Result>(
    () => kvGet<Ledger>(key),
    async (previous) => {
      const ledger = previous ?? blank();
      const { rows, data } = await personalRows(
        id,
        ledger,
        input.action === "submit" ? input.attempt : undefined,
      );
      const result = await change(actor, input, rows, ledger, undefined, data);
      await current(actor);
      return { result, ...(result.changed ? { next: ledger } : {}) };
    },
    async (previous, next) => {
      if (!previous) {
        // Publish a pointer first. A failed first write leaves no grades in the
        // index and a retry repairs it without creating another inbox.
        await retryAtomicUpdate<string[], void>(
          () => kvGet<string[]>(registry),
          (list) =>
            list?.includes(id)
              ? { result: undefined }
              : { result: undefined, next: [id, ...(list ?? [])] },
          (old, value) =>
            old
              ? kvCompareAndSet(registry, old, value)
              : kvSetNX(registry, value),
        );
      }
      return previous
        ? kvCompareAndSet(key, previous, next)
        : kvSetNX(key, next);
    },
  );
}
