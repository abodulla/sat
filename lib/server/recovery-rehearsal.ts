import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalFileStore } from "./storage/local-file.ts";
import { emptyData } from "../domain/workspace.ts";
import { workspaceRevision } from "../domain/workspace-revisions.ts";
import { verifyDailyWorkspaceBackup } from "../domain/workspace-backup-integrity.ts";
import {
  mergeRestoredWorkspaceKeepingActiveExam,
  safeWorkspaceBackupData,
} from "../domain/workspace-backups.ts";
import { parseImport } from "../domain/backups.ts";
import {
  guardianPermissions,
  nextConsentStatus,
  type ConsentRecord,
} from "../domain/consent-links.ts";
import type { Data, PracticeRecord } from "../domain/types.ts";
import type { Rehearsal } from "../domain/service-operations.ts";

/** No caller-specified data, paths, provider stores or delivery adapters. The
 * only result outside the disposable directories is a summary of checks. */
export async function recoveryRehearsal(at: string): Promise<Rehearsal> {
  const started = performance.now();
  const directory = await mkdtemp(join(tmpdir(), "sat-rehearsal-"));
  try {
    const source = new LocalFileStore(join(directory, "source"));
    const destination = () => new LocalFileStore(join(directory, "isolated"));
    const target = destination();
    const date = at.slice(0, 10);
    const attempt = (id: string): PracticeRecord => ({
      id,
      date,
      category: "Algebra",
      section: "math",
      correct: 1,
      total: 1,
      answers: {},
      categoryStats: {},
      seconds: 30,
      questionIds: [],
    });
    const older = safeWorkspaceBackupData({
      ...emptyData(),
      target: 1350,
      practices: [attempt("old"), attempt("shared")],
    });
    const snapshot = {
      version: 1,
      date,
      savedAt: at,
      data: older,
      revision: workspaceRevision(older),
    };
    const original = {
      ...emptyData(),
      target: 1480,
      practices: [attempt("shared"), attempt("new")],
    };
    const grant: ConsentRecord = {
      actorId: "guardian",
      status: "approved",
      requestedAt: at,
      updatedAt: at,
    };
    const revoked = nextConsentStatus(grant, "revoke", at, true);
    await source.set("snapshot", snapshot);
    await source.set("consent", grant);
    await target.set("progress", original);
    await target.set("consent", revoked);
    const verified = verifyDailyWorkspaceBackup(
      await source.get("snapshot"),
      date,
    );
    if (
      !verified ||
      verifyDailyWorkspaceBackup({ ...snapshot, data: original }, date)
    )
      throw Error("Snapshot verification failed.");
    const imported = parseImport({
      ...verified.data,
      role: "admin",
      consent: await source.get("consent"),
    });
    const restored = mergeRestoredWorkspaceKeepingActiveExam(
      imported,
      original,
    );
    if (
      "consent" in restored ||
      "role" in restored ||
      !(await target.compareAndSet("progress", original, restored))
    )
      throw Error("Isolated restore failed.");
    const reopened = destination();
    const saved = await reopened.get<Data>("progress");
    // A replay after a lost acknowledgement must not claim a second write.
    if (await reopened.compareAndSet("progress", original, restored))
      throw Error("Duplicate restore accepted.");
    const records = new Set(saved?.practices.map((row) => row.id));
    const retained = original.practices.filter((row) =>
      records.has(row.id),
    ).length;
    if (
      saved?.target !== older.target ||
      saved.practices.length !== 3 ||
      records.size !== 3 ||
      !records.has("old") ||
      retained !== 2
    )
      throw Error("Save reconciliation failed.");
    const denied = async () => {
      const current = await reopened.get<ConsentRecord>("consent");
      return (
        current?.status === "revoked" &&
        guardianPermissions(grant).scores &&
        !Object.values(guardianPermissions(current)).some(Boolean)
      );
    };
    if (!(await denied())) throw Error("Revocation check failed.");
    const rollbackVerified =
      (await reopened.compareAndSet("progress", saved, original)) &&
      workspaceRevision(await destination().get("progress")) ===
        workspaceRevision(original);
    const staleRejected = !(await reopened.compareAndSet(
      "progress",
      saved,
      older,
    ));
    if (
      !rollbackVerified ||
      !staleRejected ||
      !(await denied()) ||
      workspaceRevision(await source.get("snapshot")) !==
        workspaceRevision(snapshot)
    )
      throw Error("Rollback check failed.");
    return {
      at,
      restored: records.size - retained,
      retained,
      denied: 1,
      elapsedMs: Math.ceil(performance.now() - started),
      rollbackVerified,
      staleRejected,
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
