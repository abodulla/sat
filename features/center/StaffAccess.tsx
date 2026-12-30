"use client";
import { centerConflicts } from "@/lib/domain/center-conflicts";
import { CenterNotices } from "@/features/center/CenterNotices";
import { GrantDates, readDates, timing, useDeadlines } from "@/features/permissions/PermissionPanel";
import { staffActions } from "@/lib/domain/permissions";
import styles from "@/features/permissions/Permissions.module.css";
import { displayDateTime } from "@/lib/client/format";
import { useState } from "react";
import {
  dutyNames,
  type DelegatedView,
  type Duty,
  type ManagedClassroomView,
} from "@/lib/domain/center-management";
import type { ConsentLink } from "@/features/connections/types";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { ManagedClassroomDetails } from "./ManagedClassroomDetails";

const labels = {
  schedule: "Scheduling",
  attendance: "Attendance",
  enrollment: "Enrollment",
};
export function StaffAccess({
  room,
  instructors,
  busy,
  onSave,
}: {
  room: ManagedClassroomView;
  instructors: ConsentLink[];
  busy: boolean;
  onSave: (input: object & Record<string, unknown>) => Promise<boolean>;
}) {
  const [who, choose] = useState("");
  return (
    <details className={"card "+styles.panel}>
      <summary style={{ cursor: "pointer" }}>
        Staff access for this class
      </summary>
      <p>
        Assign duties to another connected instructor. Changing duties requires
        a new acceptance. Access ends when the connection or class permission is
        revoked.
      </p>
      <p>{room.name} · {room.branch?.name??"No assigned branch"}. Moving this class ends existing staff duties.</p>
      {room.staff.map((grant) => (
        <div key={grant.staffId}>
          <bdi>
            {instructors.find((i) => i.id === grant.staffId)?.name ??
              "Former connection"}
          </bdi>{" "}
          · {grant.scopes.map((s) => labels[s]).join(", ")} ·{" "}
          {grant.expiresAt && grant.expiresAt <= Date.now() ? "Expired" : grant.accepted ? "Accepted" : "Pending"}
          {grant.startsAt && " · Starts " + displayDateTime(grant.startsAt)} {grant.expiresAt && " · Expires " + displayDateTime(grant.expiresAt)}{" "}
          <button
            className="btn secondary small"
            disabled={busy}
            onClick={() => {
              if (confirm("Revoke this staff member’s duties?"))
                void onSave({
                  action: "staff",
                  staffId: grant.staffId,
                  scopes: [],
                });
            }}
          >
            Revoke duties
          </button>
        </div>
      ))}
      <form
        key={room.revision}
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const scopes = form.getAll("scope");
          const dates=readDates(form);
          dates.expiresAt??=room.management.expiresAt;
          const recipient=instructors.find(i=>i.id===who);
          if (!scopes.length) {
            alert("Choose a duty.");
            return;
          }
          if (
            confirm([recipient?.name||recipient?.email,room.name+" · "+(room.branch?.name??"No assigned branch"),...scopes.map(s=>staffActions[s as Duty]),timing(dates),"No exports, grades, messages or other classes. Assign these duties?"].join("\n")) &&
            (await onSave({ action: "staff", staffId: who, scopes, ...dates, branchId:room.branch?.id??null }))
          )
            choose("");
        }}
      >
        <label className="field">
          Connected staff member
          <select value={who} required onChange={(e) => choose(e.target.value)}>
            <option value="">Select an instructor</option>
            {instructors
              .filter((i) => i.id !== room.ownerId)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name || i.email}
                </option>
              ))}
          </select>
        </label>
        <GrantDates key={"dates:" + who} />
        <fieldset key={"duties:" + who}>
          <legend>Permitted actions</legend>
          {dutyNames.filter(d=>room.scopes.includes(d)).map((d) => (
            <label className="checkline" key={d}>
              <input
                name="scope"
                type="checkbox"
                value={d}
                defaultChecked={room.staff.some(
                  (s) => s.staffId === who && s.scopes.includes(d),
                )}
              />
              {labels[d]} · {staffActions[d]}
            </label>
          ))}
        </fieldset>
        <button
          type="submit"
          className="btn secondary small"
          disabled={busy || !who}
        >
          Assign duties
        </button>
      </form>
    </details>
  );
}

export function MyDuties({ accountId }: { accountId: string }) {
  const { value, error, update, busy } = useScopedResource<{
    serverTime:number;duties: DelegatedView[];
  }>(accountId, "/api/center/staff");

  const now=useDeadlines(value?.serverTime,value?.duties??[],update,value?.duties.some(g=>!!g.classroom));
  const duties=value?.duties.filter(d=>!d.expiresAt||d.expiresAt>now);
  return (
    <section className="card">
      <h3>Assigned center duties</h3>
      {!value && <p role="status">{error || "Checking permissions…"}</p>}
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        Reload duties
      </button>
      {duties && !duties.length && <p>No duties assigned.</p>}
      {duties?.map((d) => {
        const act = (action: string) => {
          if (confirm("Confirm this change to your duties?"))
            void update({ action, roomId: d.id, grantId: d.grantId });
        };
        return (
          <details key={d.grantId} style={{ marginBlock: 10 }}>
            <summary style={{ cursor: "pointer" }}>
              <bdi>
                {d.center} · {d.name} {d.branch&&" · "+d.branch}
              </bdi>{" "}
              {d.startsAt&&" · Starts "+displayDateTime(d.startsAt)}
              {d.expiresAt && " · Expires " + displayDateTime(d.expiresAt)}
              · {d.scopes.map((s) => labels[s]).join(", ")}
            </summary>
            {d.scopes.map(s=><p key={s}>{staffActions[s]}</p>)}
            {!d.classroom&&d.accepted&&<p>Accepted. Access begins at the scheduled start.</p>}
            {!d.classroom && !d.accepted && (
              <button
                className="btn primary small"
                disabled={busy}
                onClick={() => act("accept-duty")}
              >
                Accept duties
              </button>
            )}
            <button
              className="btn secondary small"
              disabled={busy}
              onClick={() => act("decline-duty")}
            >
              {d.accepted ? "Leave duties" : "Decline duties"}
            </button>
            {d.classroom && d.scopes.includes("schedule") &&
              centerConflicts([{ name: d.name, instructor: d.id, events: d.classroom.events }])
                .map((warning,i)=><p key={i} role="alert">{warning}</p>)}
            {d.classroom && d.scopes.includes("schedule") && <CenterNotices accountId={accountId} roomId={d.id}/>}
            {d.classroom && (
              <ManagedClassroomDetails
                room={d.classroom}
                busy={busy}
                stale={false}
                scopes={d.scopes}
                onRefresh={() => void update()}
                onSave={(payload, expected) =>
                  update({
                    ...payload,
                    expectedRevision: expected ?? d.classroom?.revision,
                    roomId: d.id,
                    grantId: d.grantId,
                  })
                }
              />
            )}
          </details>
        );
      })}
    </section>
  );
}
