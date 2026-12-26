/** Reusable consent contract for parents and learning centers.
 * Only the target student/instructor can approve an incoming request.
 */
export type ConsentKind = "parent" | "center";
export type ConsentStatus =
  "pending" | "approved" | "declined" | "revoked" | "withdrawn";
export type ConsentRecord = {
  actorId: string;
  status: ConsentStatus;
  requestedAt: string;
  updatedAt: string;
  /** Optional on legacy records. Assignment details require a separate opt-in. */
  permissions?: GuardianPermissions;
  expires?: SharingExpiry;
  history?: SharingEvent[];
  scoreReminder?: number;
  shareAssignments?: boolean;
  meetingEpoch?: string;
  /** Independent grant generations keep withdrawn reminders and achievements private. */
  calendarEpoch?: string;
  activityEpoch?: string;
  lastEmailAttemptAt?: string;
};
export type ConsentIndexEntry = {
  targetId?: string;
  requestedEmail: string;
  requestedAt: string;
};
export const MAX_LINKS: Record<ConsentKind, number> = { parent: 8, center: 40 };
export const CONSENT_REMINDER_COOLDOWN_MS = 60_000;
export function consentReminderAvailableAt(record: ConsentRecord) {
  const at = Date.parse(record.lastEmailAttemptAt ?? record.requestedAt);
  return Number.isFinite(at)
    ? new Date(at + CONSENT_REMINDER_COOLDOWN_MS).toISOString()
    : null;
}
/** A reminder reserves a single attempt without changing a consent decision. */
export function reserveConsentReminder(
  record: ConsentRecord,
  now: string,
): ConsentRecord {
  if (record.status !== "pending")
    throw Error("Only pending invitations can be resent.");
  const time = Date.parse(now);
  if (!Number.isFinite(time)) throw Error("Invalid reminder time.");
  const available = consentReminderAvailableAt(record);
  if (available && time < Date.parse(available))
    throw Error("Wait at least one minute before resending this invitation.");
  return { ...record, lastEmailAttemptAt: new Date(time).toISOString() };
}
export function updateAssignmentSharing(
  record: ConsentRecord,
  share: boolean,
  now: string,
): ConsentRecord {
  if (record.status !== "approved")
    throw Error(
      "Approve the parent connection before changing assignment sharing.",
    );
  return { ...record, ...(record.permissions ? { permissions: {...record.permissions, assignments: share} } : {}), shareAssignments: share, updatedAt: now };
}
export function canRequestConsent(
  kind: ConsentKind,
  actorRole: string,
  targetRole: string,
) {
  return kind === "parent"
    ? actorRole === "parent" && targetRole === "student"
    : actorRole === "center" && targetRole === "instructor";
}
export function canApproveConsent(kind: ConsentKind, targetRole: string) {
  return kind === "parent"
    ? targetRole === "student"
    : targetRole === "instructor";
}
export function canActOnConsent(
  status: ConsentStatus,
  action: string,
  fromTarget: boolean,
) {
  if (fromTarget)
    return action === "approve" || action === "decline"
      ? status === "pending"
      : action === "revoke" && status === "approved";
  return (
    action === "withdraw" && (status === "pending" || status === "approved")
  );
}
export function nextConsentStatus(
  record: ConsentRecord,
  action: "approve" | "decline" | "revoke" | "withdraw",
  now: string,
  fromTarget: boolean,
): ConsentRecord {
  if (!canActOnConsent(record.status, action, fromTarget))
    throw Error("This connection has changed. Refresh and try again.");
  const status: ConsentStatus =
    action === "approve"
      ? "approved"
      : action === "decline"
        ? "declined"
        : action === "revoke"
          ? "revoked"
          : "withdrawn";
  // An invitation, approval and withdrawal can arrive in the same clock
  // tick. Each decision must invalidate forms opened for the prior state.
  const previous = Date.parse(record.updatedAt);
  const updatedAt = Date.parse(now) <= previous
    ? new Date(previous + 1).toISOString()
    : now;
  return { ...record, status, updatedAt };
}
/** Only aggregate, student-approved progress may leave their private workspace. */
export function parentProgressSummary(data: {
  target: number;
  tests: readonly { date: string; rw: number; math: number }[];
  practices: readonly {
    date?: string;
    correct: number;
    total: number;
    seconds: number;
    categoryStats: Record<string, { correct: number; total: number }>;
  }[];
  tasks: readonly { done: boolean; scheduledFor?: string }[];
  mockExams?: readonly {
    id: string;
    completedAt: string;
    correct: number;
    total: number;
  }[];
}, now = Date.now()) {
  // Practice dates are saved as day keys. Report today's UTC day and the
  // preceding six days. Keep scores and individual timestamps out of activity.
  const through = new Date(now).toISOString().slice(0, 10);
  const from = new Date(now - 6 * 86400000).toISOString().slice(0, 10);
  const recentPractice = data.practices.filter(session => {
    if (!session.date) return false;
    const timestamp = Date.parse(session.date);
    if (!Number.isFinite(timestamp) || timestamp > now) return false;
    const day = new Date(timestamp).toISOString().slice(0, 10);
    return day >= from && day <= through;
  });
  const practiceWeek = {
    from, through,
    sessions: recentPractice.length,
    questions: recentPractice.reduce((count, session) => count + session.total, 0),
    minutes: Math.round(recentPractice.reduce((time, session) => time + session.seconds, 0) / 60),
  };
  const scored = data.tests
    .filter((t) => Number.isFinite(t.rw) && Number.isFinite(t.math))
    .sort((a, b) => b.date.localeCompare(a.date));
  const recent = scored[0] ?? null;
  const attempted = data.practices.reduce((n, p) => n + p.total, 0);
  const correct = data.practices.reduce((n, p) => n + p.correct, 0);
  const spentSeconds = data.practices.reduce((n, p) => n + p.seconds, 0);
  const exams = [
    ...new Map(
      (data.mockExams ?? [])
        .filter(
          (exam) =>
            typeof exam.id === "string" &&
            Number.isFinite(Date.parse(exam.completedAt)) &&
            Number.isInteger(exam.correct) &&
            Number.isInteger(exam.total) &&
            exam.total > 0 &&
            exam.correct >= 0 &&
            exam.correct <= exam.total,
        )
        .map((exam) => [exam.id, exam]),
    ).values(),
  ].sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt));
  const examQuestions = exams.reduce((total, exam) => total + exam.total, 0);
  const examCorrect = exams.reduce((total, exam) => total + exam.correct, 0);
  const topics = new Map<string, { correct: number; attempted: number }>();
  for (const session of data.practices) {
    for (const [category, stats] of Object.entries(session.categoryStats)) {
      if (!Number.isFinite(stats.total) || stats.total <= 0) continue;
      const tally = topics.get(category) ?? { correct: 0, attempted: 0 };
      tally.correct += stats.correct;
      tally.attempted += stats.total;
      topics.set(category, tally);
    }
  }
  const topic = [...topics]
    .filter(([, v]) => v.attempted >= 3)
    .sort(
      (a, b) => a[1].correct / a[1].attempted - b[1].correct / b[1].attempted,
    );
  const calendar = new Map<
    string,
    { day: string; scheduled: number; completed: number }
  >();
  for (const task of data.tasks) {
    const day = task.scheduledFor;
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const item = calendar.get(day) ?? { day, scheduled: 0, completed: 0 };
    item.scheduled++;
    if (task.done) item.completed++;
    calendar.set(day, item);
  }
  return {
    target: data.target,
    latestScore: recent
      ? { score: recent.rw + recent.math, date: recent.date }
      : null,
    // Only dates and combined scores belong in the guardian projection.
    scoreHistory: scored.map(({ date, rw, math }) => ({ date, score: rw + math })),
    recordedTests: scored.length,
    completedExams: exams.length,
    examQuestionsAttempted: examQuestions,
    examAccuracy: examQuestions
      ? Math.round((examCorrect / examQuestions) * 100)
      : null,
    latestExam: exams[0]
      ? {
          completedAt: exams[0].completedAt,
          correct: exams[0].correct,
          total: exams[0].total,
          accuracy: Math.round((exams[0].correct / exams[0].total) * 100),
        }
      : null,
    practiceWeek,
    practiceSessions: data.practices.length,
    questionsAttempted: attempted,
    practiceAccuracy: attempted
      ? Math.round((correct / attempted) * 100)
      : null,
    minutesPracticed: Math.round(spentSeconds / 60),
    weakestTopic: topic.length
      ? {
          category: topic[0][0],
          accuracy: Math.round(
            (topic[0][1].correct / topic[0][1].attempted) * 100,
          ),
          attempted: topic[0][1].attempted,
        }
      : null,
    tasksOpen: data.tasks.filter((t) => !t.done).length,
    tasksCompleted: data.tasks.filter((t) => t.done).length,
    // Long-term plans must not displace today's open items or this week's reminders.
    calendar: [...calendar.values()]
      .sort((a, b) => {
        const upcomingA = a.day >= through, upcomingB = b.day >= through;
        if (upcomingA !== upcomingB) return upcomingA ? -1 : 1;
        return upcomingA ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day);
      })
      .slice(0, 60)
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export const guardianScopes = ["scores", "activity", "assignments", "attendance", "calendar"] as const;
export type GuardianScope = typeof guardianScopes[number];
export type GuardianPermissions = Record<GuardianScope, boolean>;
export const privatePermissions: GuardianPermissions = {
  scores: false, activity: false, assignments: false, attendance: false, calendar: false,
};
export type SharingExpiry = Partial<Record<GuardianScope, number>>;
export type SharingEvent = {
  at: number;
  action: ConsentStatus | "enabled" | "disabled" | "expired" | "reminder";
  scope?: GuardianScope;
  until?: number;
  shared?: GuardianScope[];
};
export function validExpiry(value: unknown, now = Date.now()): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > now && value <= 8640000000000000;
}

export function guardianPermissions(record: ConsentRecord, now = Date.now()): GuardianPermissions {
  if (record.status !== "approved") return {...privatePermissions};
  const grants = record.permissions === undefined
    ? {scores:true,activity:true,assignments:record.shareAssignments===true,attendance:false,calendar:true}
    : validPermissions(record.permissions) ? {...record.permissions} : {...privatePermissions};
  for (const scope of guardianScopes) {
    const until = record.expires?.[scope];
    if (until !== undefined && !validExpiry(until, now)) grants[scope] = false;
  }
  return grants;
}

// A persisted deadline is also the effective time of its audit event, even
// when no session was open. Materialize elapsed events before replacing a grant.
export function sharingHistory(record: ConsentRecord, now = Date.now()): SharingEvent[] {
  const events = [...(record.history ?? [])];
  if (record.status === "approved") for (const scope of guardianScopes) {
    const at = record.expires?.[scope];
    if (at !== undefined && at <= now && record.permissions?.[scope])
      events.push({at,scope,action:"expired"});
  }
  return events.sort((a,b)=>a.at-b.at).slice(-100);
}
export function recordSharing(prior:ConsentRecord, next:ConsentRecord, event:SharingEvent) {
  next.history = [...sharingHistory(prior,event.at),event].slice(-100);
  next.updatedAt = new Date(Math.max(event.at,Date.parse(prior.updatedAt)+1)).toISOString();
  if (next.status !== "approved") {
    next.permissions = {...privatePermissions};
    next.shareAssignments = false;
    delete next.expires;
  } else if (next.expires) {
    // Pruning a deadline must not restore the underlying stored boolean.
    next.permissions=guardianPermissions(next,event.at);
    next.shareAssignments=next.permissions.assignments;
    next.expires = Object.fromEntries(Object.entries(next.expires).filter(([,until])=>until>event.at));
  }
  if (next.status !== "approved" || !guardianPermissions(prior,event.at).scores || event.scope === "scores")
    delete next.scoreReminder;
  return next;
}
export function validPermissions(value: unknown): value is GuardianPermissions {
  return !!value && typeof value === "object" && Object.keys(value).length === guardianScopes.length &&
    guardianScopes.every(scope => typeof (value as GuardianPermissions)[scope] === "boolean");
}
export function sharedProgress(summary: ReturnType<typeof parentProgressSummary>, allowed: GuardianPermissions) {
  const {target,latestScore,scoreHistory,recordedTests,examAccuracy,latestExam,practiceAccuracy,weakestTopic,
    completedExams,examQuestionsAttempted,practiceSessions,questionsAttempted,minutesPracticed,
    tasksOpen,tasksCompleted,calendar,practiceWeek} = summary;
  return {
    ...(allowed.scores ? {target,latestScore,scoreHistory,recordedTests,examAccuracy,latestExam,practiceAccuracy,weakestTopic} : {}),
    ...(allowed.activity ? {practiceWeek,completedExams,examQuestionsAttempted,practiceSessions,questionsAttempted,minutesPracticed,tasksOpen,tasksCompleted} : {}),
    ...(allowed.calendar ? {calendar} : {}),
  };
}
