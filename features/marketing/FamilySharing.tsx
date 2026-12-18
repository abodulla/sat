"use client";
import { useLanguage } from "@/features/studio/Language";
import { arabicSharing } from "@/lib/domain/arabic-sharing";
import { useState } from "react";
import {
  guardianScopes,
  privatePermissions,
  type GuardianScope,
} from "@/lib/domain/consent-links";
import styles from "./FamilySharing.module.css";

const examples: Record<GuardianScope, string> = {
  scores: "Last practice exam · 41 of 54 Reading and Writing questions correct",
  activity: "Study log · 25 minutes of algebra practice",
  assignments: "Classwork · Linear functions quiz submitted",
  attendance: "Attendance · Present at Tuesday’s workshop",
  calendar: "Calendar · Review flashcards on Thursday",
};
const examplesAr: Record<GuardianScope, string> = {
  scores: "آخر اختبار تجريبي · ٤١ إجابة صحيحة من أصل ٥٤ في القراءة والكتابة",
  activity: "سجل الدراسة · ٢٥ دقيقة من التدريب على الجبر",
  assignments: "الواجبات · تم تسليم اختبار الدوال الخطية",
  attendance: "الحضور · حضر الطالب ورشة الثلاثاء",
  calendar: "التقويم · مراجعة البطاقات يوم الخميس",
};
export function FamilySharing() {
  const { ar, language } = useLanguage();
  const [grants, setGrants] = useState([
    privatePermissions,
    privatePermissions,
  ]);
  const [index, choose] = useState(0);
  const visible = guardianScopes.filter((s) => grants[index][s]);
  function update(scope?: GuardianScope) {
    setGrants((all) =>
      all.map((old, i) =>
        i !== index
          ? old
          : scope
            ? { ...old, [scope]: !old[scope] }
            : { ...privatePermissions },
      ),
    );
  }
  return (
    <section
      {...language}
      className={styles.preview}
      id="sharing-preview"
      aria-labelledby="sharing-title"
    >
      <div>
        <h2 id="sharing-title">
          {ar ? "جرّب المشاركة العائلية" : "Try family sharing"}
        </h2>
        <p>
          {ar
            ? "هذا مثال ببيانات خيالية. اختر بصفتك الطالب ما يمكن لكل ولي أمر رؤيته. تبقى اختياراتك في هذه الصفحة فقط."
            : "Fictional example. As the student, choose what each guardian can see. Your selections stay on this page."}
        </p>
        <label>
          {ar ? "معاينة ما يراه" : "Preview for"}{" "}
          <select
            value={index}
            onChange={(e) => choose(Number(e.target.value))}
          >
            <option value="0">{ar ? "ولي الأمر الأول" : "Guardian A"}</option>
            <option value="1">{ar ? "ولي الأمر الثاني" : "Guardian B"}</option>
          </select>
        </label>
        <fieldset>
          <legend>{ar ? "أذونات يحددها الطالب" : "Student permissions"}</legend>
          {guardianScopes.map((s) => (
            <label key={s}>
              <input
                type="checkbox"
                checked={grants[index][s]}
                onChange={() => update(s)}
              />
              {ar
                ? arabicSharing[s]
                : s === "activity"
                  ? "Study activity"
                  : s[0].toUpperCase() + s.slice(1)}
            </label>
          ))}
        </fieldset>
        <button
          type="button"
          className="public-button public-button--outline"
          disabled={!visible.length}
          onClick={() => update()}
        >
          {ar
            ? "إلغاء كل أذونات ولي الأمر هذا"
            : "Revoke all for this guardian"}
        </button>
      </div>
      <div className={styles.view} aria-live="polite" aria-atomic="true">
        <h3>
          {ar
            ? index
              ? "ما يراه ولي الأمر الثاني"
              : "ما يراه ولي الأمر الأول"
            : "Guardian " + (index ? "B" : "A") + " sees"}
        </h3>
        {visible.length ? (
          visible.map((s) => <p key={s}>{ar ? examplesAr[s] : examples[s]}</p>)
        ) : (
          <p>{ar ? "لا توجد سجلات مشتركة." : "No shared records."}</p>
        )}
      </div>
    </section>
  );
}
