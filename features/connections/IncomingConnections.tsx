"use client";
import { useLanguage } from "@/features/studio/Language";
import { arabicSharing } from "@/lib/domain/arabic-sharing";
import { useState } from "react";
import {
  RefreshCcw,
  ShieldCheck,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import { useConsentLinks } from "./useConsentLinks";
import {
  type ConsentKind,
  guardianScopes,
  privatePermissions,
  type GuardianPermissions,
} from "@/lib/domain/consent-links";
import { InstructorClassroomProposals } from "@/features/center/InstructorClassroomProposals";

export function IncomingConnections({
  accountId,
  kind,
  onToast,
}: {
  accountId: string;
  kind: ConsentKind;
  onToast: (message: string, error?: boolean) => void;
}) {
  const { links, loading, error, busy, refresh, mutate } = useConsentLinks(
    kind,
    onToast,
    accountId,
  );
  const { ar, language } = useLanguage();
  const parent = kind === "parent";
  const [choices, setChoices] = useState<Record<string, GuardianPermissions>>(
    {},
  );
  // A new request from the same guardian starts with every category private.
  const choiceKey = (item: { id: string; requestedAt: string }) =>
    JSON.stringify([accountId, item.id, item.requestedAt]);
  const decide = (
    action: "approve" | "decline" | "revoke",
    item: { id: string; requestedAt: string },
  ) => {
    const { id } = item;
    const selected = choices[choiceKey(item)] ?? privatePermissions;
    const decisions = {
      approve: "الموافقة على الطلب",
      decline: "رفض الطلب",
      revoke: "إلغاء الوصول",
    };
    const detailAr =
      action === "approve" && parent
        ? " ستتم مشاركة " +
          (guardianScopes
            .filter((scope) => selected[scope])
            .map((scope) => arabicSharing[scope])
            .join("، ") || "لا شيء") +
          "."
        : action === "revoke" && !parent
          ? " ستتوقف مشاركة ملخصات الصفوف وإدارة المركز لصفوفك. ستبقى بيانات التسجيل والتدريس محفوظة."
          : "";
    const detail =
      action === "approve" && parent
        ? " Shared categories: " +
          (guardianScopes.filter((scope) => selected[scope]).join(", ") ||
            "none") +
          "."
        : action === "revoke" && !parent
          ? " This stops classroom summary sharing and all center management for classrooms assigned to you. Student enrollment and teaching records are preserved."
          : "";
    if (
      !window.confirm(
        ar
          ? "هل تؤكد " +
              decisions[action] +
              (parent ? " لولي الأمر هذا؟" : " لهذا المركز؟") +
              detailAr
          : "Confirm " +
              action +
              " for this " +
              (parent ? "parent" : "learning center") +
              "?" +
              detail,
      )
    )
      return;
    void mutate(action, {
      requesterId: id,
      ...(parent && action === "approve" ? { permissions: selected } : {}),
    });
  };
  return (
    <div className="role-operation-page" {...language}>
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            {ar
              ? parent
                ? "حساب الطالب / الخصوصية"
                : "حساب المعلّم / الخصوصية"
              : (parent ? "STUDENT ACCOUNT" : "INSTRUCTOR ACCOUNT") +
                " / PRIVACY"}
          </span>
          <h2>
            {ar
              ? parent
                ? "ارتباطات أولياء الأمور"
                : "دعوات المراكز"
              : parent
                ? "Parent Connections"
                : "Center Invitations"}
          </h2>
          <p>
            {ar
              ? parent
                ? "اختر ما يراه كل ولي أمر. يمكنك إيقاف المشاركة في أي وقت."
                : "تتيح الموافقة مشاركة نشاط الصف وأعداد الحضور ومواعيد الحصص. تتطلب إدارة صف جديد للمركز موافقتك بشكل منفصل أدناه."
              : parent
                ? "Choose what each parent may see. You can stop sharing at any time."
                : "An approved connection shares class-level activity, attendance counts and session dates. Management of a new center classroom needs your separate approval below."}
          </p>
        </div>
        <button
          className="btn secondary"
          type="button"
          onClick={refresh}
          disabled={busy || loading}
        >
          <RefreshCcw size={16} /> {ar ? "تحديث" : "Refresh"}
        </button>
      </header>
      <section className="card consent-safety-intro">
        <ShieldCheck size={19} />
        <div>
          <strong>
            {ar
              ? "الموافقة قرارك دائمًا."
              : "Approval is always your decision."}
          </strong>
          <p>
            {ar
              ? parent
                ? "لا توافق إلا إذا كنت تعرف ولي الأمر. لن تتم مشاركة إجاباتك أو ملاحظاتك الشخصية أو أسئلتك المحفوظة."
                : "اقبل فقط المؤسسات التي تثق بها. لا يتضمن الملخص قائمة الطلاب أو درجاتهم الفردية أو إجاباتهم. تتطلب إدارة المركز للصف موافقتك وإقرار الطلاب بالتسجيل."
              : parent
                ? "Only connect with a parent or guardian you recognize. No answers, personal notes or saved questions are shared."
                : "Only accept an organization you trust. Summary sharing excludes student rosters, individual grades and question answers. Center-managed classes additionally require your approval and students' enrollment acknowledgement."}
          </p>
        </div>
      </section>
      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading && (
        <p className="card role-operation-status" role="status">
          {ar ? "جارٍ تحميل طلبات الارتباط…" : "Loading connection requests…"}
        </p>
      )}
      {!loading && links.length === 0 && (
        <p className="card role-operation-status">
          {ar
            ? parent
              ? "لا توجد طلبات بعد. يمكن لولي الأمر طلب الارتباط باستخدام بريدك المسجل في SAT Studio."
              : "لا توجد دعوات من المراكز. يمكن للمركز إرسال دعوة إلى بريدك المسجل بصفتك معلّمًا."
            : parent
              ? "No parents have requested access yet. A parent can request a connection using your SAT Studio email."
              : "No centers have invited you. A center can send an invitation to your registered instructor email."}
        </p>
      )}
      {!loading && (
        <div className="role-operation-cards">
          {links.map((item) => (
            <article className="card consent-link-card" key={item.id}>
              <div className="consent-link-primary">
                <span className="role-operation-avatar" aria-hidden="true">
                  {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong dir="auto">{item.name ?? item.email}</strong>
                  <small dir="ltr">{item.email}</small>
                  <small>
                    {ar ? "تاريخ الطلب" : "Requested"}{" "}
                    {new Date(item.requestedAt).toLocaleDateString(
                      ar ? "ar" : undefined,
                    )}
                  </small>
                </div>
                <span className={"consent-status " + item.status}>
                  {ar
                    ? ((
                        {
                          pending: "قيد الانتظار",
                          approved: "مقبول",
                          declined: "مرفوض",
                          revoked: "أُلغي الوصول",
                          withdrawn: "سُحب الطلب",
                        } as Record<string, string>
                      )[item.status] ?? item.status)
                    : item.status}
                </span>
              </div>
              {parent &&
                (item.status === "pending" || item.status === "approved") && (
                  <fieldset>
                    <legend>
                      {ar
                        ? "مشاركة مع ولي الأمر هذا"
                        : "Share with this guardian"}
                    </legend>
                    {guardianScopes.map((scope) => (
                      <label className="checkline" key={scope}>
                        <input
                          type="checkbox"
                          disabled={busy || loading}
                          checked={
                            (item.status === "approved"
                              ? item.permissions
                              : choices[choiceKey(item)])?.[scope] === true
                          }
                          onChange={(event) => {
                            const enabled = event.target.checked;
                            if (item.status === "approved")
                              void mutate("sharing", {
                                requesterId: item.id,
                                scope,
                                enabled,
                              });
                            else {
                              const key = choiceKey(item);
                              setChoices((old) => ({
                                ...old,
                                [key]: {
                                  ...(old[key] ?? privatePermissions),
                                  [scope]: enabled,
                                },
                              }));
                            }
                          }}
                        />
                        {ar
                          ? arabicSharing[scope]
                          : {
                              scores: "Scores and accuracy",
                              activity: "Practice and task activity",
                              assignments:
                                "Assignment titles, deadlines and status",
                              attendance: "Class attendance",
                              calendar: "Study calendar",
                            }[scope]}
                      </label>
                    ))}
                    <small>
                      {ar
                        ? "تتطلب مشاركة نتائج الواجبات تفعيل أذونات الواجبات والدرجات معًا."
                        : "Assignment results require both assignments and scores."}
                    </small>
                  </fieldset>
                )}
              <div className="consent-link-actions">
                {item.status === "pending" && (
                  <>
                    <button
                      type="button"
                      className="btn primary small"
                      disabled={busy}
                      onClick={() => decide("approve", item)}
                    >
                      <UserRoundCheck size={15} /> {ar ? "موافقة" : "Approve"}
                    </button>
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => decide("decline", item)}
                    >
                      <UserRoundX size={15} /> {ar ? "رفض" : "Decline"}
                    </button>
                  </>
                )}
                {item.status === "approved" && (
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => decide("revoke", item)}
                  >
                    {ar ? "إلغاء الوصول" : "Revoke access"}
                  </button>
                )}
                {item.status !== "approved" && item.status !== "pending" && (
                  <small className="muted">
                    {ar
                      ? "هذا الارتباط غير نشط."
                      : "This connection is inactive."}
                  </small>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {!parent && <InstructorClassroomProposals onToast={onToast} />}
    </div>
  );
}
