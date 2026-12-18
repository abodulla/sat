"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLanguage } from "@/features/studio/Language";
import { request } from "@/lib/client/api";
import type { CenterReviewView } from "@/lib/domain/center-review";

const labels = {
  existing: ["Existing access", "وصول سابق"],
  approved: ["Approved", "معتمد"],
  pending: ["Pending review", "بانتظار المراجعة"],
  rejected: ["Changes requested", "مطلوب تعديل البيانات"],
  suspended: ["Suspended", "موقوف"],
};
const fields = {
  organization: ["Branch or campus", "الفرع أو المقر"],
  coordinator: ["Responsible staff member", "الموظف المسؤول"],
  documentation: [
    "Registration or accreditation document title",
    "عنوان وثيقة التسجيل أو الاعتماد",
  ],
  preference: ["Operating hours and format", "ساعات العمل وطريقة التدريس"],
};
type Props = {
  accountId: string;
  target?: string;
  children?: ReactNode;
  logout?: () => void;
};
export function CenterGate({
  accountId,
  children,
  logout,
}: {
  accountId?: string | null;
  children: ReactNode;
  logout: () => void;
}) {
  return accountId ? (
    <RecordReview accountId={accountId} key={accountId} logout={logout}>
      {children}
    </RecordReview>
  ) : (
    <>{children}</>
  );
}
export function CenterReview({
  accountId,
  target,
}: {
  accountId: string;
  target: string;
}) {
  const [open, setOpen] = useState(false);
  const { ar } = useLanguage();
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <summary>{ar ? "التحقق من المركز" : "Verify center"}</summary>
      {open && <RecordReview key={accountId+target} accountId={accountId} target={target} />}
    </details>
  );
}
function RecordReview({ accountId, children, target, logout }: Props) {
  const { ar, language, t } = useLanguage(),
    lang = ar ? 1 : 0;
  const [record, setRecord] = useState<CenterReviewView>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const sync = useCallback(
    async (body?: object) => {
      const current = ++seq.current;
      setBusy(true);
      setError("");
      try {
        const reply = await request<CenterReviewView>(
          "/api/center/review" +
            (target ? "?target=" + encodeURIComponent(target) : ""),
          body ? "POST" : "GET",
          body,
          { accountId, timeoutMs: 12000 },
        );
        if (current === seq.current) setRecord(reply);
      } catch (err) {
        if (current === seq.current) setError((err as Error).message);
      } finally {
        if (current === seq.current) setBusy(false);
      }
    },
    [accountId, target],
  );
  useEffect(() => {
    void sync();
  }, [sync]);
  const allowed =
    record?.status === "approved" || record?.status === "existing";
  if (!target && allowed) return <>{children}</>;
  const panel = (
    <section
      {...language}
      className="card"
      style={{ overflowWrap: "anywhere", marginBlock: 12 }}
    >
      <h3>{ar ? "التحقق من مركز التعلّم" : "Learning center verification"}</h3>
      {error && <p role="alert">{t(error)}</p>}
      {busy && <p role="status">{ar ? "جارٍ التحديث…" : "Updating…"}</p>}
      {record && (
        <>
          <p role="status">
            <strong>{labels[record.status][lang]}</strong> ·{" "}
            {new Date(record.at).toLocaleDateString(ar ? "ar" : undefined)}
          </p>
          {record.note && <p dir="auto">{record.note}</p>}
          {target ? (
            <form
              key={record.revision}
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void sync({
                  action: form.get("decision"),
                  note: form.get("note"),
                  confirmed: form.has("confirmed"),
                  expected: record.revision,
                });
              }}
            >
              <dl>
                {Object.entries(fields).map(([key, title]) => (
                  <div key={key}>
                    <dt>{title[lang]}</dt>
                    <dd dir="auto">
                      {record.details[key as keyof typeof fields] || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
              {record.history?.length ? (
                <details>
                  <summary>{ar ? "سجل القرارات" : "Review history"}</summary>
                  <ul>
                    {record.history.map((entry) => (
                      <li key={entry.at}>
                        {labels[entry.status][lang]} · {entry.at} ·{" "}
                        {entry.actor}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <label className="field">
                {ar ? "القرار" : "Decision"}
                <select required name="decision" defaultValue="">
                  <option value="">
                    {ar ? "اختر قرارًا" : "Choose decision"}
                  </option>
                  {record.status !== "approved" && (
                    <option
                      value="approved"
                      disabled={
                        !record.details.documentation ||
                        !record.details.coordinator
                      }
                    >
                      {ar ? "اعتماد المركز" : "Approve center"}
                    </option>
                  )}
                  {record.status === "pending" && (
                    <option value="rejected">
                      {ar ? "طلب تعديلات" : "Request changes"}
                    </option>
                  )}
                  {allowed && (
                    <option value="suspended">
                      {ar ? "تعليق الوصول" : "Suspend access"}
                    </option>
                  )}
                </select>
              </label>
              <label className="field">
                {ar ? "ملاحظة تظهر للمركز" : "Decision note visible to center"}
                <input name="note" required minLength={5} maxLength={240} />
              </label>
              <label>
                <input name="confirmed" type="checkbox" required />{" "}
                {ar
                  ? "راجعت الأدلة بشكل مستقل وتحققت من القرار."
                  : "I independently reviewed the evidence and confirmed this decision."}
              </label>
              <button type="submit" className="btn primary" disabled={busy}>
                {ar ? "تسجيل القرار" : "Record decision"}
              </button>
            </form>
          ) : (
            <form
              className="form-grid"
              key={record.revision}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void sync({
                  ...Object.fromEntries(form),
                  action: "submit",
                  expected: record.revision,
                });
              }}
            >
              <p className="full">
                {ar
                  ? "يراجع المسؤول بيانات المركز قبل فتح الفصول. اكتب عنوان المستند فقط، وتجنّب أرقام الهوية وبيانات الطلاب."
                  : "An administrator must review your center before classrooms open. Provide a document title only. Exclude personal ID numbers and student data."}
              </p>
              {Object.entries(fields).map(([key, title]) => (
                <label key={key} className="field">
                  {title[lang]}
                  <input
                    name={key}
                    maxLength={100}
                    required={key === "documentation" || key === "coordinator"}
                    defaultValue={record.details[key as keyof typeof fields]}
                  />
                </label>
              ))}
              <button className="btn primary" disabled={busy}>
                {ar
                  ? "إرسال بيانات المركز للمراجعة"
                  : "Submit center details for review"}
              </button>
            </form>
          )}
        </>
      )}
      <button
        type="button"
        className="btn secondary"
        disabled={busy}
        onClick={() => void sync()}
      >
        {ar ? "تحديث حالة المركز" : "Refresh center status"}
      </button>
      {logout && (
        <button type="button" className="btn ghost" onClick={logout}>
          {ar ? "تسجيل الخروج" : "Sign out"}
        </button>
      )}
    </section>
  );
  return target ? (
    panel
  ) : (
    <main style={{ maxWidth: 760, margin: "auto", padding: 16 }}>{panel}</main>
  );
}
