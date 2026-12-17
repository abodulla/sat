import { kvGet,kvSet } from "@/lib/server/storage";
import { accountWorkspaceRevision,workspaceRevision } from "@/lib/domain/workspace-revisions";
import {pruneMockExamHistory} from "@/lib/domain/mock-exams";
import type {Data} from "@/lib/domain/types";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { assertWorkspaceRevisionAccount, getWorkspaceVersioned, saveWorkspaceVersioned } from "@/lib/server/workspaces";
import { parseImport } from "@/lib/core";
import { mergeRestoredWorkspaceKeepingActiveExam } from "@/lib/domain/workspace-backups";
import { ApplicationError } from "@/lib/server/errors";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  listDailyWorkspaceBackups,
  readDailyWorkspaceBackup,
} from "@/lib/server/workspace-backups";

type Rollback={before:Data; checksum:string; after:string; expiresAt:number};
const rollbackKey=(id:string,revision:string)=>"workspace-rollback:"+id+":"+workspaceRevision(revision);
async function rollbackFor(id:string,revision:string) {
  const item=await kvGet<Rollback>(rollbackKey(id,revision));
  return item && item.after===revision && item.expiresAt>Date.now() &&
    workspaceRevision(item.before)===item.checksum ? item : null;
}
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only, authenticated snapshots. No admin or other user can supply an ID:
 * the logged-in session always determines which account is queried.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to view your private backups.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (user.role === "admin")
      return fail("Student or instructor workspace required.", 403);
    const date = req.nextUrl.searchParams.get("date");
    if (date !== null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        return fail("Invalid backup date.", 400);
      const snapshot = await readDailyWorkspaceBackup(user.id, date);
      return snapshot
        ? json({ backup: snapshot })
        : fail("No cloud backup is available for that date.", 404);
    }
    const {revision}=await getWorkspaceVersioned(user.id);
    const undo=await rollbackFor(user.id,revision);
    return json({ backups: await listDailyWorkspaceBackups(user.id), ...(undo?{rollback:undo.checksum}:{}) });
  } catch (error) {
    if (error instanceof RangeError) return fail(error.message, 400);
    return fail("Private backups are temporarily unavailable.", 503);
  }
}

/**
 * Restore only the signed-in learner's verified snapshot and require the
 * *current* workspace revision. A second tab cannot silently overwrite more
 * recent scores, practice or study tasks.
 */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.",403);
  try {
    const user=await loggedInAccount();
    if(!user)return fail("Sign in to restore your private backup.",401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if(user.role==="admin")
      return fail("Student or instructor workspace required.",403);
    const input=await body(req,2048);
    if(input.date==="undo"){
      assertWorkspaceRevisionAccount(user.id,input.expectedRevision);
      const current=await getWorkspaceVersioned(user.id);
      if(current.revision!==input.expectedRevision || current.data.activeExam)
        return fail("Recent work has changed. Reload before undoing a restore.",409);
      const item=await rollbackFor(user.id,current.revision);
      if(!item || item.checksum!==input.expectedBackupRevision)return fail("No matching restore can be undone.",412);
      const revision=await saveWorkspaceVersioned(user.id,item.before,current.revision);
      return json({ok:true,data:item.before,revision,restoredDate:"undo"});
    }
    if(typeof input.date!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.date))
      return fail("Choose a valid recovery date.",400);
    assertWorkspaceRevisionAccount(user.id, input.expectedRevision);
    // The user must restore exactly the archived version they previewed.
    // This is separate from the current workspace revision: an archive can
    // change or be replaced after preview without a local editing conflict.
    if(input.expectedBackupRevision===undefined)
      return fail("Preview this backup before requesting a restore.",428);
    if(typeof input.expectedBackupRevision!=="string"||
       !/^[a-f0-9]{64}$/.test(input.expectedBackupRevision))
      return fail("Invalid previewed backup revision.",400);
    // No write is permitted if this snapshot has expired or its checksum
    // no longer matches the stored content.
    const snapshot=await readDailyWorkspaceBackup(user.id,input.date);
    if(!snapshot)return fail("This recovery snapshot is unavailable.",404);
    if(snapshot.revision!==input.expectedBackupRevision)
      return fail("This backup changed since you previewed it. Open a new preview before restoring.",412);
    const current=await getWorkspaceVersioned(user.id);
    if(current.revision!==input.expectedRevision)
      return fail("Your workspace changed in another tab. Reload and review before restoring.",409);
    if(current.data.activeExam)
      return fail("Finish your active SAT exam before restoring saved history.",409);
    // Normalization preserves supported historic data and prevents imported
    // records from bypassing the usual workspace shape constraints.
    const restored=mergeRestoredWorkspaceKeepingActiveExam(
      parseImport(snapshot.data),current.data,
    );
    // No capabilities, consents or account records are part of this checkpoint.
    // A failed checkpoint write aborts the restore. Lookup is bound to the
    // resulting revision, so a subsequent save prevents an unsafe rollback.
    const after=accountWorkspaceRevision(user.id,restored.mockExams?
      {...restored,mockExams:pruneMockExamHistory(restored.mockExams)}:restored);
    if(after!==current.revision)
      await kvSet(rollbackKey(user.id,after),{before:current.data,after,
        checksum:workspaceRevision(current.data),expiresAt:Date.now()+86400000},86400);
    const revision=await saveWorkspaceVersioned(
      user.id,restored,input.expectedRevision,
    );
    return json({ok:true,data:restored,revision,restoredDate:snapshot.date});
  } catch(error) {
    if(error instanceof RangeError)return fail(error.message,400);
    if(error instanceof ApplicationError)return fail(error.message,error.status);
    if(error instanceof TypeError)return fail(error.message,400);
    return fail("Private recovery is temporarily unavailable.",503);
  }
}
