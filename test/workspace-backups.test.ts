import test from "node:test";
import assert from "node:assert/strict";
import {
  eligibleWorkspaceBackupDates,
  safeWorkspaceBackupData,
  mergeRestoredWorkspaceKeepingActiveExam,
  validWorkspaceBackupDate,
  WORKSPACE_BACKUP_DAYS,
  WORKSPACE_BACKUP_TTL_SECONDS,
} from "../lib/domain/workspace-backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import { verifyDailyWorkspaceBackup } from "../lib/domain/workspace-backup-integrity.ts";
import { workspaceRevision } from "../lib/domain/workspace-revisions.ts";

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

test("restoring older SAT history never discards the current unfinished exam",()=>{
  const activeExam={
    id:"12345678-1234-1234-1234-123456789abc",
    accessToken:"a".repeat(64),answers:{"rw-1":2},
    questionIndex:4,
  };
  const current={...emptyData(),target:1520,activeExam};
  const historical={...emptyData(),target:1350,
    tests:[{id:"old",date:"2026-11-10",rw:570,math:630,
      mistakes:{},source:"original",notes:"Saved review"}]};
  const restored=mergeRestoredWorkspaceKeepingActiveExam(historical,current);
  assert.equal(restored.target,1350);
  assert.equal(restored.tests[0].id,"old");
  assert.deepEqual(restored.activeExam,activeExam);
  assert.equal(historical.activeExam,undefined,
    "The historical file must not be mutated with live access tokens.");
  // A truly new account has no current exam capability to preserve.
  assert.deepEqual(mergeRestoredWorkspaceKeepingActiveExam(historical,emptyData()),historical);
  const maliciousHistorical={...historical,activeExam:{
    ...activeExam,id:"99999999-9999-9999-9999-999999999999",
  }};
  assert.deepEqual(mergeRestoredWorkspaceKeepingActiveExam(
    maliciousHistorical,current).activeExam,activeExam,
    "Imported data cannot replace a currently active exam capability.");
});

test("daily backup read detects corruption without returning modified progress",()=>{
  const date="2026-11-13";
  const data={...emptyData(),name:"Recovery fixture",target:1460,
    tests:[{id:"a",date:"2026-11-11",rw:600,math:610,
      mistakes:{},source:"original",notes:"Private notes"}]};
  const backup={date,savedAt:"2026-11-13T12:30:00.000Z",
    revision:workspaceRevision(data),data};
  const valid=verifyDailyWorkspaceBackup(backup,date);
  assert.equal(valid?.data.target,1460);
  assert.equal(valid?.revision,backup.revision);
  assert.notEqual(valid?.data,backup.data,"Export must be a safe copy.");
  const changed={...backup,data:{...data,target:1520}};
  assert.equal(verifyDailyWorkspaceBackup(changed,date),null,
    "A stale checksum cannot certify changed scores.");
  assert.equal(verifyDailyWorkspaceBackup({...backup,revision:"f".repeat(64)},date),null);
  assert.equal(verifyDailyWorkspaceBackup({...backup,data:{...data,activeExam:{
    id:"exam",accessToken:"secret",answers:{},questionIndex:0,
  }}},date),null,"Stored daily recovery files never include active exam capabilities.");
  assert.equal(verifyDailyWorkspaceBackup({...backup,date:"2026-11-12"},date),null);
  assert.equal(verifyDailyWorkspaceBackup({...backup,savedAt:"bad date"},date),null);
  assert.equal(verifyDailyWorkspaceBackup({...backup,data:{name:"Missing lists"}},date),null);
  assert.equal(verifyDailyWorkspaceBackup(null,date),null);
  assert.equal(backup.data.target,1460);
});
