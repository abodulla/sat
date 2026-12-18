"use client";
import { services, type CostReport } from "@/lib/domain/provider-cost";
import { useLanguage } from "@/features/studio/Language";

const names = {
  tutor: ["Tutor", "المعلّم الذكي"],
  agent: ["Study Agent", "وكيل الدراسة"],
  coach: ["Coach", "المدرّب"],
  drafts: ["Workspace drafts", "مسودات مساحات العمل"],
};

export function ProviderCosts({ report }: { report: CostReport | null }) {
  const { ar, language } = useLanguage();
  const tr = (en: string, arabic: string) => (ar ? arabic : en);
  const items = services.flatMap((service) => {
    const usage = report?.services[service];
    return usage ? [{ service, ...usage }] : [];
  });
  const currency = new Intl.NumberFormat(ar ? "ar" : "en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 8,
  });
  return (
    <section
      className="card"
      {...language}
      aria-labelledby="provider-cost-heading"
    >
      <h3 id="provider-cost-heading">
        {tr(
          "AI usage and estimated cost",
          "استخدام الذكاء الاصطناعي والتكلفة التقديرية",
        )}
      </h3>
      {!report ? (
        <p role="status">
          {tr(
            "Provider counts are unavailable. Try Refresh.",
            "تعذّر تحميل بيانات الاستخدام. أعد التحديث.",
          )}
        </p>
      ) : (
        <>
          <p className="muted">
            <bdi>
              {report.from} – {report.through} UTC
            </bdi>
          </p>
          {!items.length ? (
            <p>
              {tr(
                "No provider responses recorded for this period.",
                "لم تُسجّل ردود من المزوّد لهذه الفترة.",
              )}
            </p>
          ) : (
            items.map((row) => (
              <article
                key={row.service}
                style={{ marginBlock: 14, overflowWrap: "anywhere" }}
              >
                <h4>{names[row.service][ar ? 1 : 0]}</h4>
                <p>
                  {tr(
                    "Responses with token counts",
                    "الردود التي تتضمن عدد الرموز",
                  )}{" "}
                  <bdi>
                    {row.reported} / {row.responses}
                  </bdi>
                </p>
                {row.reported > 0 && (
                  <p>
                    {tr("Input tokens", "رموز الإدخال")} {row.input} ·{" "}
                    {tr("Of these, cached", "منها مخزّن مؤقتًا")} {row.cached} ·{" "}
                    {tr("Output tokens", "رموز الإخراج")} {row.output}
                  </p>
                )}
                <p>
                  {row.priced > 0 ? (
                    <>
                      {tr(
                        "Estimated cost for priced responses",
                        "تكلفة الردود المسعّرة تقديريًا",
                      )}{" "}
                      <bdi>
                        ({row.priced}/{row.responses})
                      </bdi>{" "}
                      <strong>{currency.format(row.estimatedUsd)}</strong>
                    </>
                  ) : (
                    tr(
                      "Cost unavailable. Usage data or operator rates are missing.",
                      "التكلفة غير متاحة. بيانات الاستخدام أو أسعار المزوّد غير مكتملة.",
                    )
                  )}
                </p>
              </article>
            ))
          )}
          <p className="muted">
            {tr(
              "Estimates use reported usage and operator rates at response time. A tool call may require several responses. Missing data, discounts and other charges can change the invoice. Student allowances are tracked separately.",
              "تعتمد التقديرات على الاستخدام المُبلّغ عنه والأسعار المحددة عند الرد. قد يتطلب استخدام الأدوات عدة ردود. قد تختلف الفاتورة بسبب البيانات الناقصة أو الخصومات أو الرسوم الأخرى. تُحسب حصص الطلاب بشكل منفصل.",
            )}
          </p>
        </>
      )}
    </section>
  );
}
