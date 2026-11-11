import test from "node:test";
import assert from "node:assert/strict";
import {
  eligibleWorkspaceBackupDates,
  safeWorkspaceBackupData,
  validWorkspaceBackupDate,
  WORKSPACE_BACKUP_DAYS,
  WORKSPACE_BACKUP_TTL_SECONDS,
} from "../lib/domain/workspace-backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";

test("private SAT backups retain a bounded 14-day UTC window",()=>{
  const now=new Date("2026-11-11T23:40:00.000Z");
  const dates=eligibleWorkspaceBackupDates(now);
  assert.equal(dates.length,WORKSPACE_BACKUP_DAYS);
  assert.equal(dates[0],"2026-11-11");
  assert.equal(dates.at(-1),"2026-10-29");
  assert.equal(validWorkspaceBackupDate(dates.at(-1),now),true);
  assert.equal(validWorkspaceBackupDate("2026-10-28",now),false);
  assert.equal(validWorkspaceBackupDate("2026-11-12",now),false);
  assert.equal(validWorkspaceBackupDate("2026-11-31",now),false);
  assert.equal(validWorkspaceBackupDate("../../secrets",now),false);
  assert.equal(validWorkspaceBackupDate(20261111,now),false);
  assert.equal(WORKSPACE_BACKUP_TTL_SECONDS,15*24*60*60);
  assert.throws(()=>eligibleWorkspaceBackupDates(now,100),/Invalid backup/);
});

test("cloud recovery archives do not preserve live exam access tokens",()=>{
  const data={
    ...emptyData(),name:"A real learner",target:1500,
    tests:[{id:"one",date:"2026-11-10",rw:550,math:610,
      mistakes:{},source:"practice",notes:"Private notebook"}],
    activeExam:{
      id:"12345678-1234-1234-1234-123456789abc",
      accessToken:"secret-exam-capability-token",
      answers:{"rw-1":2},
      questionIndex:0,
    },
  };
  const archive=safeWorkspaceBackupData(data);
  assert.equal(archive.activeExam,undefined);
  assert.equal(archive.tests.length,1);
  assert.equal(archive.tests[0].notes,"Private notebook");
  assert.equal(archive.target,1500);
  assert.ok(!JSON.stringify(archive).includes("secret-exam-capability-token"));
  archive.tests[0].notes="Updated later";
  assert.equal(data.tests[0].notes,"Private notebook",
    "Backup must not mutate the caller's original progress.");
});
