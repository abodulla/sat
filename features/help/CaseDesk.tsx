"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { ReviewedDraft } from "@/features/academy/ReviewedDraft";
import { useState } from "react";
import type { visibleCases } from "@/lib/domain/cases";
import { request } from "@/lib/client/api";
type Rows = ReturnType<typeof visibleCases>;
export function CaseDesk({
  accountId,
  admin,
}: {
  accountId: string;
  admin: boolean;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [rows, setRows] = useState<Rows>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [id, setId] = useState("");
  async function run(input?: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ cases: Rows }>(
        "/api/cases",
        input ? "POST" : "GET",
        input,
        { accountId, timeoutMs: 15000 },
      );
      setRows(result.cases);
      return true;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="card"
      onToggle={(e) => {
        if (e.currentTarget.open && !rows && !busy) void run();
      }}
    >
      <summary>
        {admin
          ? ui("Support, corrections and incidents")
          : ui("Report a problem or check a request")}
      </summary>
      <p>
        {ui("Include a page or item ID and what went wrong. Leave out passwords, personal details, assessment text and answer keys. This inbox is not an emergency service.")}
      </p>
      <form
        className="field"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget,
            fields = new FormData(form);
          const ref = id || crypto.randomUUID();
          setId(ref);
          if (
            await run({
              action: "open",
              id: ref,
              kind: fields.get("kind"),
              summary: fields.get("summary"),
            })
          ) {
            form.reset();
            setId("");
          }
        }}
      >
        <label>
          {ui("Category")}
          <select name="kind" disabled={busy}>
            <option value="support">{ui("Support")}</option>
            <option value="correction">{ui("Academic correction")}</option>
            <option value="incident">{ui("Safety or privacy incident")}</option>
          </select>
        </label>
        <label>
          {ui("What happened?")}
          <textarea
            disabled={busy}
            required
            name="summary"
            minLength={8}
            maxLength={800}
          />
        </label>
        <button className="btn primary" disabled={busy}>
          {ui("Submit report")}
        </button>
      </form>
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void run()}
      >
        {ui("Refresh requests")}
      </button>
      {busy && <p role="status">{ui("Updating requests…")}</p>}
      {error && <p role="alert">{error}</p>}
      {rows?.length === 0 && <p>{ui("No requests yet.")}</p>}
      {rows?.map((c) => {
        const action = (action: string, response?: string) =>
          run({ action, id: c.id, revision: c.revision, response });
        return (
          <article
            className="card"
            key={c.id}
            style={{ overflowWrap: "anywhere", marginBlock: 12 }}
          >
            <h4>
              {c.kind} · {c.id.slice(0, 8)} · {c.status}
            </h4>
            <p dir="auto">{c.summary}</p>
            {c.response && <p dir="auto">{c.response}</p>}
            {admin && c.history && (
              <details>
                <summary>{ui("Case history")}</summary>
                {c.history.map((h, i) => (
                  <p key={i}>
                    {new Date(h.at).toLocaleString()} · {h.action} ·{" "}
                    {h.by.slice(0, 8)}
                  </p>
                ))}
              </details>
            )}
            {admin && !c.own && c.status === "open" && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void action("claim")}
              >
                {ui("Assign to me")}
              </button>
            )}
            {admin && c.assignedToMe && c.status === "assigned" && (
              <ReviewedDraft
                accountId={accountId}
                kind="case"
                subject={c.id}
                key={c.id + ":" + c.revision}
              />
            )}
            {admin && c.assignedToMe && c.status === "assigned" && (
              <form
                className="field"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(
                    "respond",
                    String(new FormData(e.currentTarget).get("response")),
                  );
                }}
              >
                <label>
                  {ui("Response")}
                  <textarea
                    required
                    minLength={8}
                    maxLength={800}
                    name="response"
                    defaultValue={c.response}
                  />
                </label>
                <button disabled={busy} className="btn secondary">
                  {c.kind === "support"
                    ? ui("Send and close")
                    : ui("Request independent review")}
                </button>
              </form>
            )}
            {admin && !c.own && !c.assignedToMe && c.status === "review" && (
              <div className="role-actions">
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => void action("return")}
                >
                  {ui("Return for revision")}
                </button>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => void action("approve")}
                >
                  {ui("Approve response and close")}
                </button>
              </div>
            )}
          </article>
        );
      })}
    </details>
  );
}
