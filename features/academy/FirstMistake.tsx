"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import { explainSteps } from "@/lib/domain/first-mistake";

export function FirstMistake({ draft }: { draft: (text: string) => void }) {
  const { t: ui } = useInterfaceLanguage();
  const [work, setWork] = useState(""),
    [checked, check] = useState(false);
  const [ar, toggle] = useState(false);
  return (
    <details className="tutor-selected-question">
      <summary>
        {ui("First Mistake Detection ·")} <span lang="ar">اكتشاف أول خطأ</span>
      </summary>
      <div lang={ar ? "ar" : "en"} dir={ar ? "rtl" : "ltr"}>
        <button
          className="btn ghost small"
          type="button"
          onClick={() => toggle(!ar)}
        >
          {ar ? "English" : "العربية"}
        </button>
        <label className="field">
          {ar
            ? "اكتب معادلة خطية ثم خطوات الحل، كل خطوة في سطر. التحقق محلي."
            : "Write a linear equation, then one step per line. This check runs on your device."}
          <textarea
            dir="ltr"
            rows={5}
            maxLength={1200}
            value={work}
            placeholder={"3x + 2 = 14\n3x = 12\nx = 4"}
            onChange={(e) => {
              setWork(e.target.value);
              check(false);
            }}
          />
        </label>
        <button
          className="btn secondary"
          type="button"
          onClick={() => check(true)}
        >
          {ar ? "تحقق من الخطوات" : "Check my steps"}
        </button>
        <p role="status">{checked ? explainSteps(work, ar) : ""}</p>
        {checked && work.trim() && (
          <button
            className="btn ghost"
            type="button"
            onClick={() =>
              draft(
                (ar
                  ? "راجع خطواتي وأعطني تلميحًا."
                  : "Check my steps and give one hint.") +
                  "\n" +
                  work,
              )
            }
          >
            {ar ? "نسخ إلى مسودة السؤال" : "Copy to Tutor draft"}
          </button>
        )}
      </div>
    </details>
  );
}
