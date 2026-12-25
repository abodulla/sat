import { createHash } from "node:crypto";
import type { Classroom, ClassAssignment, ClassQuestion } from "../academy";
import { audience, eligible } from "../domain/teaching";
import { reject } from "./errors";
import { kvGet } from "./storage";
import { learnerDeadline } from "../domain/classroom-attempt-timing";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function selection(
  pool: ClassQuestion[],
  id: string,
  n: number,
  parallel: boolean,
) {
  const sorted = pool
    .map((q) => ({ q, k: digest(id + q.id) }))
    .sort((a, b) => a.k.localeCompare(b.k))
    .map((x) => x.q);
  if (!parallel) return { ids: sorted.slice(0, n).map((q) => q.id) };
  const pairs = new Map<string, ClassQuestion>(),
    ids: string[] = [],
    alternate: string[] = [];
  for (const q of sorted) {
    const key = [
      q.section,
      q.category,
      q.skill,
      q.difficulty,
      q.answerType,
    ].join("/");
    const first = pairs.get(key);
    if (!first) {
      pairs.set(key, q);
      continue;
    }
    ids.push(first.id);
    alternate.push(q.id);
    pairs.delete(key);
    if (ids.length === n) break;
  }
  if (ids.length !== n)
    reject(
      "Not enough reviewed pairs for this plan. Reduce count or broaden the selection.",
    );
  return { ids, alternate };
}
const strings = (v: unknown) =>
  Array.isArray(v) && v.every((x) => typeof x === "string")
    ? (v as string[])
    : [];
export function delivery(
  room: Classroom,
  input: Record<string, unknown>,
  a: ClassAssignment,
  alternate?: string[],
) {
  if (!input.delivery) return;
  const d = input.delivery as Record<string, unknown>;
  const ids = audience(
    room,
    strings(d.groups),
    strings(d.individuals),
    d.whole === true,
  );
  if (JSON.stringify(ids) !== JSON.stringify(strings(d.preview)))
    reject("Recipients changed. Review before publishing.", 409);
  const attempts = Number(d.attempts),
    minutes = Number(d.minutes);
  if (
    !Number.isInteger(attempts) ||
    attempts < 1 ||
    attempts > 5 ||
    !Number.isInteger(minutes) ||
    minutes < 0 ||
    minutes > 120
  )
    reject("Check attempts and extra minutes.");
  const extra = Object.fromEntries(
    strings(d.accommodations).map((id) => {
      if (!ids.includes(id)) reject("Accommodation recipient is missing.");
      return [id, minutes];
    }),
  );
  const starts =
    typeof d.starts === "string" && d.starts ? d.starts : undefined;
  if (
    starts &&
    (!Number.isFinite(Date.parse(starts)) ||
      (a.dueAt && Date.parse(starts) >= Date.parse(a.dueAt)))
  )
    reject("Check the opening date.");
  if (
    d.ticket &&
    (a.kind !== "quiz" || a.questionIds.length + a.customQuestions.length > 5)
  )
    reject("Use a quiz of up to five questions for an exit ticket.");
  if (alternate && (a.customQuestions.length || !d.parallel))
    reject("Parallel forms use reviewed catalog questions only.");
  if (d.parallel && !alternate) reject("Review both forms before publishing.");
  const forms = alternate
    ? Object.fromEntries(
        ids.map((id, i) => [id, i % 2 ? ("B" as const) : ("A" as const)]),
      )
    : undefined;
  a.rules = {
    recipients: ids,
    attempts: d.ticket ? 1 : attempts,
    extra,
    starts,
    ticket: !!d.ticket,
    alternate,
    forms,
  };
}
export async function workload(
  room: Classroom,
  ids: string[],
  due: string | null,
) {
  if (!due) return 0;
  // Aggregate only a count. No external titles, learner IDs, calendar entries or tasks leave the server.
  const counts = await Promise.all(
    ids.map(async (student) => {
      const rooms = (await kvGet<string[]>("academy-index:" + student)) ?? [];
      return (
        await Promise.all(
          [...new Set([...rooms, room.id])].slice(0, 40).map(async (id) => {
            const other =
              id === room.id
                ? room
                : await kvGet<Classroom>("academy-room:" + id);
            if (!other?.members.some((m) => m.id === student)) return false;
            return other.assignments.some(
              (a) =>
                eligible(a, student) &&
                a.rules?.decisions?.[student] !== "excused" &&
                Math.abs(
                  Date.parse(learnerDeadline(a, student) ?? "") -
                    Date.parse(due),
                ) < 86400000 &&
                !other.submissions.some(
                  (s) => s.studentId === student && s.assignmentId === a.id,
                ),
            );
          }),
        )
      ).some(Boolean);
    }),
  );
  return counts.filter(Boolean).length;
}
