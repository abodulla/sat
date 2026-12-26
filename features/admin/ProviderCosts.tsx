"use client";
import { focusBriefingTarget } from "./briefing-target";
import { displayDate, fmt } from "@/lib/client/format";
import { services, type CostReport } from "@/lib/domain/provider-cost";

const names = {
  tutor: "Tutor",
  agent: "Study Agent",
  coach: "Coach",
  drafts: "Workspace drafts",
};

export function ProviderCosts({ report }: { report: CostReport | null }) {
  const items = services.flatMap((service) => {
    const usage = report?.services[service];
    return usage ? [{ service, ...usage }] : [];
  });
  const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 8,
  });
  return (
    <section ref={node=>focusBriefingTarget(node,"service:costs")} className="card" aria-labelledby="provider-cost-heading">
      <h3 id="provider-cost-heading">AI usage and estimated cost</h3>
      {!report ? (
        <p role="status">Provider counts are unavailable. Try Refresh.</p>
      ) : (
        <>
          <p className="muted">
            <bdi>
              {displayDate(report.from)} – {displayDate(report.through)} UTC
            </bdi>
          </p>
          {!items.length ? (
            <p>No provider responses recorded for this period.</p>
          ) : (
            items.map((row) => (
              <article
                key={row.service}
                style={{ marginBlock: 14, overflowWrap: "anywhere" }}
              >
                <h4>{names[row.service]}</h4>
                <p>
                  Responses with token counts{" "}
                  <bdi>
                    {fmt(row.reported)} / {fmt(row.responses)}
                  </bdi>
                </p>
                {row.reported > 0 && (
                  <p>
                    Input tokens {fmt(row.input)} · Of these, cached {fmt(row.cached)} ·{" "}
                    Output tokens {fmt(row.output)}
                  </p>
                )}
                <p>
                  {row.priced > 0 ? (
                    <>
                      Estimated cost for priced responses{" "}
                      <bdi>
                        ({fmt(row.priced)}/{fmt(row.responses)})
                      </bdi>{" "}
                      <strong>{currency.format(row.estimatedUsd)}</strong>
                    </>
                  ) : (
                    "Cost unavailable. Usage data or operator rates are missing."
                  )}
                </p>
              </article>
            ))
          )}
          <p className="muted">
            Estimates use reported usage and operator rates at response time. A
            tool call may require several responses. Missing data, discounts and
            other charges can change the invoice. Student allowances are tracked
            separately.
          </p>
        </>
      )}
    </section>
  );
}
