import type { NextRequest } from "next/server";
import { centerReportCsv } from "@/lib/domain/consent-summaries";
import { csvField } from "@/lib/domain/gradebook";
import { listConsent, stillShared, type ConsentView } from "@/lib/server/consent-links";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { entitlements } from "@/lib/server/entitlements";
import {
  commercialBody,
  commercialRequest,
} from "@/lib/server/entitlements/http";
import { EntitlementFailure } from "@/lib/server/entitlements/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: NextRequest) {
  return commercialRequest(request, { write: true }, async (actor) => {
    if (actor.role !== "parent" && actor.role !== "center")
      throw new EntitlementFailure(
        "role_forbidden",
        "Family or learning center access required.",
        403,
      );
    const input = await commercialBody(request);
    const account = await loggedInAccount();
    if (!account || account.id !== actor.id || account.role !== actor.role)
      throw new EntitlementFailure(
        "conflict",
        "Your signed-in account changed. Reopen your workspace.",
        409,
      );
    await entitlements.require(actor, "reports.detailed");
    const { links }: { links: ConsentView[] } = await listConsent(
      actor.role,
      account,
    );
    if (actor.role === "center") {
      const classrooms = links
        .filter((item) => item.status === "approved")
        .flatMap((item) => item.classrooms ?? [])
        .filter(room => input.branchId === undefined || room.branch?.id === input.branchId)
        .filter(room => input.classroomId === undefined || room.id === input.classroomId);
      if (!classrooms.length)
        throw new EntitlementFailure(
          "scope_forbidden",
          "No currently shared classrooms are available to export.",
          403,
        );
      await entitlements.require(actor, "reports.detailed", { consume: true });
      const current=await loggedInAccount();
      if (current?.id!==actor.id || current.role!=="center" ||
          !(await Promise.all(links.filter(item=>item.status==="approved").map(item=>stillShared("center",actor.id,item)))).every(Boolean))
          throw new EntitlementFailure("scope_forbidden","Classroom access changed. Reopen this report.",403);
      return { csv: centerReportCsv(classrooms) };
    }
    const link = links.find(
      (item) =>
        item.id === input.studentId &&
        item.status === "approved" &&
        item.progress,
    );
    if (!link?.progress || (!link.permissions?.scores && !link.permissions?.activity))
      throw new EntitlementFailure(
        "scope_forbidden",
        "This learner has not shared progress with your account.",
        403,
      );
    const progress = link.progress;
    const rows = [
      ["Learner", link.name ?? ""],
      ["Recorded scores", progress.recordedTests],
      ["Latest recorded score", link.permissions.scores ? progress.latestScore?.score ?? "" : undefined],
      ...(link.permissions.scores ? progress.scoreHistory?.map(s => ["Recorded score on " + s.date, s.score]) ?? [] : []),
      ["Practice sessions", progress.practiceSessions],
      ["Practice questions attempted", progress.questionsAttempted],
      ["Practice accuracy (%)", link.permissions.scores ? progress.practiceAccuracy ?? "" : undefined],
      ["Completed exams", progress.completedExams],
      ["Exam accuracy (%)", link.permissions.scores ? progress.examAccuracy ?? "" : undefined],
      ["Study tasks completed", progress.tasksCompleted],
    ];
    await entitlements.require(actor, "reports.detailed", { consume: true });
    if((await loggedInAccount())?.id!==actor.id || !await stillShared("parent",actor.id,link))
      throw new EntitlementFailure("scope_forbidden","Sharing changed. Reopen this report.",403);
    return {
      csv: rows.filter(row=>row[1] !== undefined).map((row) => row.map(v=>csvField(v ?? "")).join(",")).join("\r\n") + "\r\n",
    };
  });
}
