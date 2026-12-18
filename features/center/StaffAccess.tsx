"use client";
import { useState } from "react";
import {
  dutyNames,
  type DelegatedView,
  type Duty,
  type ManagedClassroomView,
} from "@/lib/domain/center-management";
import type { ConsentLink } from "@/features/connections/types";
import { useLanguage } from "@/features/studio/Language";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { ManagedClassroomDetails } from "./ManagedClassroomDetails";

const labels = {
  schedule: ["Scheduling", "الجدولة"],
  attendance: ["Attendance", "الحضور"],
  enrollment: ["Enrollment", "التسجيل"],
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
  const { ar, language } = useLanguage();
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const [who, choose] = useState("");
  return (
    <details className="card" {...language}>
      <summary style={{ cursor: "pointer" }}>
        {tr("Staff access for this class", "صلاحيات الموظفين لهذا الصف")}
      </summary>
      <p>
        {tr(
          "Assign duties to another connected instructor. Changing duties requires a new acceptance. Access ends when the connection or class permission is revoked.",
          "اختر معلّمًا آخر مرتبطًا بالمركز. يتطلب تغيير المهام قبولًا جديدًا. ينتهي الوصول عند إلغاء الارتباط أو تفويض الصف.",
        )}
      </p>
      {room.staff.map((grant) => (
        <div key={grant.staffId}>
          <bdi>
            {instructors.find((i) => i.id === grant.staffId)?.name ??
              tr("Former connection", "ارتباط سابق")}
          </bdi>{" "}
          · {grant.scopes.map((s) => labels[s][+ar]).join("، ")} ·{" "}
          {grant.accepted
            ? tr("Accepted", "مقبول")
            : tr("Pending", "قيد الانتظار")}{" "}
          <button
            className="btn secondary small"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  tr(
                    "Revoke this staff member’s duties?",
                    "هل تريد سحب مهام هذا الموظف؟",
                  ),
                )
              )
                void onSave({
                  action: "staff",
                  staffId: grant.staffId,
                  scopes: [],
                });
            }}
          >
            {tr("Revoke duties", "سحب المهام")}
          </button>
        </div>
      ))}
      <form
        key={room.revision}
        onSubmit={async (e) => {
          e.preventDefault();
          const scopes = new FormData(e.currentTarget).getAll("scope");
          if (!scopes.length) {
            alert(tr("Choose a duty.", "اختر مهمة."));
            return;
          }
          if (
            confirm(
              tr(
                "Assign the selected duties for this classroom?",
                "هل تريد إسناد المهام المحددة لهذا الصف؟",
              ),
            ) &&
            (await onSave({ action: "staff", staffId: who, scopes }))
          )
            choose("");
        }}
      >
        <label className="field">
          {tr("Connected staff member", "الموظف المرتبط بالمركز")}
          <select value={who} required onChange={(e) => choose(e.target.value)}>
            <option value="">
              {tr("Select an instructor", "اختر معلّمًا")}
            </option>
            {instructors
              .filter((i) => i.id !== room.ownerId)
              .map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name || i.email}
                </option>
              ))}
          </select>
        </label>
        <fieldset key={who}>
          <legend>{tr("Permitted actions", "المهام المسموح بها")}</legend>
          {dutyNames.map((d) => (
            <label className="checkline" key={d}>
              <input
                name="scope"
                type="checkbox"
                value={d}
                defaultChecked={room.staff.some(
                  (s) => s.staffId === who && s.scopes.includes(d),
                )}
              />
              {labels[d][+ar]}
            </label>
          ))}
        </fieldset>
        <button
          type="submit"
          className="btn secondary small"
          disabled={busy || !who}
        >
          {tr("Assign duties", "إسناد المهام")}
        </button>
      </form>
    </details>
  );
}

export function MyDuties({ accountId }: { accountId: string }) {
  const { value, error, update, busy } = useScopedResource<{
    duties: DelegatedView[];
  }>(accountId, "/api/center/staff");
  const { ar, language } = useLanguage();
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  return (
    <section className="card" {...language}>
      <h3>{tr("Assigned center duties", "مهام المركز المسندة إليّ")}</h3>
      {!value && (
        <p role="status">
          {error
            ? ar
              ? "تعذّر جلب المهام. حاول مرة أخرى."
              : error
            : tr("Checking permissions…", "جارٍ التحقق من الصلاحيات…")}
        </p>
      )}
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        {tr("Reload duties", "تحديث المهام")}
      </button>
      {value && !value.duties.length && (
        <p>{tr("No duties assigned.", "لم تُسند إليك مهام.")}</p>
      )}
      {value?.duties.map((d) => {
        const act = (action: string) => {
          if (
            confirm(
              tr("Confirm this change to your duties?", "هل تؤكد تغيير مهامك؟"),
            )
          )
            void update({ action, roomId: d.id, grantId: d.grantId });
        };
        return (
          <details key={d.grantId} style={{ marginBlock: 10 }}>
            <summary style={{ cursor: "pointer" }}>
              <bdi>
                {d.center} · {d.name}
              </bdi>{" "}
              · {d.scopes.map((s) => labels[s][+ar]).join("، ")}
            </summary>
            {!d.classroom && (
              <button
                className="btn primary small"
                disabled={busy}
                onClick={() => act("accept-duty")}
              >
                {tr("Accept duties", "قبول المهام")}
              </button>
            )}
            <button
              className="btn secondary small"
              disabled={busy}
              onClick={() => act("decline-duty")}
            >
              {d.classroom
                ? tr("Leave duties", "ترك المهام")
                : tr("Decline duties", "رفض المهام")}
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
