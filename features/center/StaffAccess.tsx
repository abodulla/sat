"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { displayDateTime } from "@/lib/client/format";
import { useState, useEffect } from "react";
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
    <details className="card">
      <summary style={{ cursor: "pointer" }}>
        Staff access for this class
      </summary>
      <p>
        Assign duties to another connected instructor. Changing duties requires
        a new acceptance. Access ends when the connection or class permission is
        revoked.
      </p>
      {room.staff.map((grant) => (
        <div key={grant.staffId}>
          <bdi>
            {instructors.find((i) => i.id === grant.staffId)?.name ??
              "Former connection"}
          </bdi>{" "}
          · {grant.scopes.map((s) => labels[s]).join(", ")} ·{" "}
          {grant.expiresAt && grant.expiresAt <= Date.now() ? "Expired" : grant.accepted ? "Accepted" : "Pending"}
          {grant.expiresAt && " · " + displayDateTime(grant.expiresAt)}{" "}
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
          const until = form.get("until");
          const expiresAt = until ? new Date(String(until)).getTime() : undefined;
          if (!scopes.length) {
            alert("Choose a duty.");
            return;
          }
          if (
            confirm("Assign the selected duties for this classroom?") &&
            (await onSave({ action: "staff", staffId: who, scopes, expiresAt }))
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
        <label className="field">Access expires (optional, local time)
          <DateInput withTime name="until" />
        </label>
        <fieldset key={who}>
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
              {labels[d]}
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
    duties: DelegatedView[];
  }>(accountId, "/api/center/staff");

  const [now,tick]=useState(Date.now);
  const duties=value?.duties.filter(d=>!d.expiresAt||d.expiresAt>now);
  const next=Math.min(...(duties??[]).map(d=>d.expiresAt??Infinity));
  useEffect(()=>{
    if(!Number.isFinite(next))return;
    const timer=setTimeout(()=>tick(Date.now()),Math.min(2147483647,Math.max(1,next-Date.now())));
    return ()=>clearTimeout(timer);
  },[next,now]);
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
                {d.center} · {d.name}
              </bdi>{" "}
              {d.expiresAt && " · Expires " + displayDateTime(d.expiresAt)}
              · {d.scopes.map((s) => labels[s]).join(", ")}
            </summary>
            {!d.classroom && (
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
              {d.classroom ? "Leave duties" : "Decline duties"}
            </button>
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
