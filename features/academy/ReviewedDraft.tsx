"use client";
import { useState } from "react";
import {
  teachingTopics,
  teachingDrafts,
  type DraftKind,
} from "@/lib/domain/assistant";
import { request } from "@/lib/client/api";
import { useLanguage } from "@/features/studio/Language";
type Props = { accountId: string; kind: DraftKind; subject?: string };
const notices = {
  lesson:
    "Choose a task and topic. Only the topic and type of draft go to the provider. A successful response uses your tutoring allowance.",
  family:
    "Only shared study and score totals for this learner go to the provider. Names and personal notes are excluded.",
  rooms:
    "Only room capacities, accessibility and counts of reservations go to the provider.",
  case: "Only the assigned case category, workflow steps and review rule go to the provider. Report text stays private.",
  quality:
    "Only aggregate case counts and token totals from the last seven complete UTC days go to the provider. Prices and spending stay private.",
};
const noticesAr: Record<keyof typeof notices, string> = {
  lesson:
    "اختر مهمة وموضوعًا. يُرسل إلى مزوّد الخدمة موضوع الدرس ونوع المسودة فقط. يُخصم الرد الناجح من رصيد المعلّم الذكي.",
  family:
    "لا يُرسل إلا إجمالي نشاط الدراسة والدرجات التي شاركها هذا الطالب. لا تُرسل الأسماء أو الملاحظات الشخصية.",
  rooms: "لا تُرسل إلا سعة القاعات وإمكانية الوصول إليها وأعداد الحجوزات.",
  case: "لا تُرسل إلا فئة الحالة المسندة إليك وخطوات التعامل معها وشروط المراجعة. يبقى نص البلاغ خاصًا.",
  quality:
    "تُرسل أعداد الحالات وإجمالي رموز الاستخدام فقط خلال آخر سبعة أيام كاملة بالتوقيت العالمي. تبقى الأسعار ومبالغ الإنفاق خاصة.",
};
const tasksAr: Record<DraftKind, string> = {
  lesson: "درس",
  quiz: "اختبار قصير",
  rubric: "معايير التقييم",
  intervention: "خطة دعم",
  feedback: "ملاحظات للطالب",
  family: "ملخص الدراسة",
  rooms: "اقتراحات الجدولة",
  case: "خطوات معالجة الحالة",
  quality: "جودة الخدمة",
};
const topicsAr: Record<(typeof teachingTopics)[number], string> = {
  "Linear equations": "المعادلات الخطية",
  Quadratics: "المعادلات التربيعية",
  Triangles: "المثلثات",
  Ratios: "النسب",
  Probability: "الاحتمالات",
  "Reading evidence": "الأدلة من النص",
  Inference: "الاستنتاج",
  Transitions: "أدوات الربط",
  "Subject–verb agreement": "التوافق بين الفعل والفاعل",
  Punctuation: "علامات الترقيم",
};
export function ReviewedDraft({ accountId, kind, subject }: Props) {
  const { ar, language } = useLanguage();
  const [pending, setPending] = useState(false),
    [draft, setDraft] = useState(""),
    [error, setError] = useState("");
  const [action, select] = useState<string>(kind),
    [topic, choose] = useState<string>(teachingTopics[0]);
  async function run() {
    if (pending) return;
    setPending(true);
    setDraft("");
    setError("");
    try {
      const result = await request<{ draft: string }>(
        "/api/assistant",
        "POST",
        {
          kind: action,
          confirmed: true,
          subject,
          topic,
          arabic: ar,
          requestId: crypto.randomUUID(),
        },
        { accountId, timeoutMs: 25000 },
      );
      setDraft(result.draft);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <details
      {...language}
      className="card"
      style={{ marginBlock: 12, overflowWrap: "anywhere" }}
    >
      <summary style={{ cursor: "pointer" }}>
        {ar ? "مسودة للمراجعة" : "AI draft for review"} ·{" "}
        {ar
          ? kind === "lesson"
            ? "مواد التدريس"
            : tasksAr[kind]
          : kind === "lesson"
            ? "Teaching materials"
            : kind === "family"
              ? "Study summary"
              : kind === "rooms"
                ? "Scheduling suggestions"
                : kind === "case"
                  ? "Case workflow"
                  : "Service quality"}
      </summary>
      <p>
        {ar
          ? (noticesAr[kind as keyof typeof noticesAr] ?? noticesAr.lesson)
          : (notices[kind as keyof typeof notices] ?? notices.lesson)}{" "}
        {ar
          ? "راجع المسودة وعدّلها قبل استخدامها. لن تُرسل إلى أي مستخدم ولن تُطبّق تلقائيًا."
          : "Review and edit the result before using it. Nothing is sent to another user or applied automatically."}
      </p>
      {kind === "lesson" && (
        <div className="form-grid">
          <label>
            {ar ? "نوع المسودة" : "Draft type"}
            <select
              disabled={pending}
              value={action}
              onChange={(e) => {
                select(e.target.value);
                setDraft("");
              }}
            >
              {teachingDrafts.map((d) => (
                <option key={d} value={d}>
                  {ar ? tasksAr[d] : d}
                </option>
              ))}
            </select>
          </label>
          <label>
            {ar ? "موضوع الدرس" : "Teaching topic"}
            <select
              disabled={pending}
              value={topic}
              onChange={(e) => {
                choose(e.target.value);
                setDraft("");
              }}
            >
              {teachingTopics.map((d) => (
                <option key={d} value={d}>
                  {ar ? topicsAr[d] : d}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <button
        type="button"
        className="btn secondary"
        disabled={pending}
        onClick={() => void run()}
      >
        {ar
          ? pending
            ? "جارٍ الإعداد…"
            : "تأكيد وإنشاء المسودة"
          : pending
            ? "Preparing…"
            : "Confirm and generate"}
      </button>
      {error && <p role="alert">{error}</p>}
      {draft && (
        <label className="field">
          {ar ? "مسودة قابلة للتعديل" : "Editable draft"}
          <textarea
            dir="auto"
            rows={8}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
      )}
    </details>
  );
}
