"use client";
import { focusBriefingTarget, openCases } from "@/features/admin/briefing-target";
import { useTabDraft } from "@/features/studio/useTabDraft";
import { ResponseLibrary, ResponseForm } from "@/features/admin/AdminQuality";
import { flags, type ReviewData } from "@/lib/domain/admin-quality";
import { ReviewedDraft } from "@/features/academy/ReviewedDraft";
import { useState, type Ref } from "react";
import type { visibleCases } from "@/lib/domain/cases";
import { ApiError, request } from "@/lib/client/api";
type Rows = ReturnType<typeof visibleCases>;
export function CaseDesk({
  accountId,
  admin,
  deskRef,
}: {
  deskRef?: Ref<HTMLDetailsElement>;
  accountId: string;
  admin: boolean;
}) {
  const [fromBriefing] = useState(() => admin && openCases(accountId));
  const [rows, setRows] = useState<Rows>();
  const [report,setReport]=useState("");
  const [templates,setTemplates]=useState<ReviewData["templates"]>([]);
  const [operation, setOperation] = useState<"loading" | "saving" | null>(null);
  const busy = operation !== null;
  const [error, setError] = useState("");
  const draft = useTabDraft<{id:string;kind:string;summary:string}>("support");
  const [initial] = useState(()=>draft.read());
  const [id, setId] = useState(initial?.id ?? "");
  const [reasons,setReasons] = useState<Record<string,string>>({});
  const [submitted, setSubmitted] = useState(false);
  async function run(input?: object) {
    if (busy) return;
    setOperation(input ? "saving" : "loading");
    setError("");
    try {
      const result = await request<{ cases: Rows; report?:string }>(
        "/api/cases",
        input ? "POST" : "GET",
        input,
        { accountId, timeoutMs: 15000 },
      );
      if(admin && result.report===undefined) throw new ApiError("Administrator access changed.",403);
      setRows(result.cases);
      setReport(result.report??"");
      return true;
    } catch (e) {
      if(e instanceof ApiError && [401,403,409].includes(e.status)){
        setRows(undefined);
        setReport("");
        setTemplates([]);
        setReasons({});
      }
      setError((e as Error).message);
    } finally {
      setOperation(null);
    }
  }
  return (
    <details
      ref={deskRef}
      open={fromBriefing || undefined}
      className="card support-desk"
      onToggle={(e) => {
        if (e.currentTarget.open && !rows && !busy) void run();
      }}
    >
      <summary>
        {admin
          ? "Support, corrections and incidents"
          : "Report a problem or check a request"}
      </summary>
      <p id="support-guidance">
        Describe what went wrong and include the page or item ID. Omit passwords,
        payment details, personal information, exam questions and answer keys.
        This inbox is not an emergency service.
      </p>
      <form
        className="field"
        onChange={e=>{
          const fields=new FormData(e.currentTarget);
          const ref=id || crypto.randomUUID();
          setId(ref);
          setSubmitted(false);
          draft.write({id:ref,kind:String(fields.get("kind")),summary:String(fields.get("summary"))});
        }}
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
            draft.write();
            form.reset();
            form.kind.value = "support";
            (form.elements.namedItem("summary") as HTMLTextAreaElement).value = "";
            setSubmitted(true);
            setId("");
          }
        }}
      >
        <label>
          Category
          <select defaultValue={initial?.kind} name="kind" disabled={operation === "saving"}>
            <option value="support">Support</option>
            <option value="correction">Academic correction</option>
            <option value="relationship">Relationship dispute</option>
            <option value="incident">Safety or privacy incident</option>
          </select>
        </label>
        <label>
          What happened?
          <textarea
            disabled={operation === "saving"}
            required
            defaultValue={initial?.summary}
            name="summary"
            aria-describedby="support-guidance"
            rows={4}
            minLength={8}
            maxLength={800}
          />
        </label>
        <button className="btn primary" disabled={busy}>
          Submit report
        </button>
      </form>
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void run()}
      >
        Refresh requests
      </button>
      {submitted && <p role="status">Report received. Check its status below.</p>}
      {busy && <p role="status">Updating requests…</p>}
      {error && <p role="alert">{error}</p>}
      {admin&&rows&&<>
        <details>
          <summary>Redacted text report</summary>
          <p>Only categories, decisions and counts are included. Private messages, names and identifiers are excluded.</p>
          <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{report||"No reports yet."}</p>
          {report&&<a download="support-summary.txt" href={"data:text/plain;charset=utf-8,"+encodeURIComponent(report)}>Download text report</a>}
        </details>
        <ResponseLibrary accountId={accountId} change={setTemplates}/>
      </>}
      {!busy && !error && rows?.length === 0 && <p>No requests yet.</p>}
      {rows?.map((c) => {
        const action = (action: string, response?: string) => {
          const reason = action === "respond" ? undefined : reasons[c.id]?.trim();
          if (action !== "respond" && (!reason || reason.length < 4)) {
            setError("Enter a reason of at least four characters.");
            document.getElementById("case-reason-"+c.id)?.focus();
            return;
          }
          return run({ action, id: c.id, revision: c.revision, response, reason });
        };
        return (
          <article
            className="card"
            key={c.id}
            ref={node=>focusBriefingTarget(node,"case:"+c.id)}
            style={{ overflowWrap: "anywhere", marginBlock: 12 }}
          >
            <h4>
              {c.kind === "relationship" ? "Relationship dispute" : c.kind} · {c.id.slice(0, 8)} · {c.status}{admin&&c.priority==="High"?" · High priority":""}
            </h4>
            <p dir="auto">{c.summary}</p>
            {c.response && <p dir="auto">{c.response}</p>}
            {admin && c.history && (
              <details>
                <summary>Case history</summary>
                {c.history.map((h, i) => (
                  <p key={i}>
                    {new Date(h.at).toLocaleString("en-US")} · {h.action} ·{" "}
                    {h.by.slice(0, 8)} · {h.reason ?? "Earlier case update"}
                  </p>
                ))}
              </details>
            )}
            {admin&&c.aiFlag&&<p>AI review · {c.aiFlag}</p>}
            {admin && !c.own && (c.status === "open" || (c.status === "review" && !c.assignedToMe)) &&
              <label className="field">Reason for decision (4–400 characters)
                <input id={"case-reason-"+c.id} value={reasons[c.id] ?? ""} maxLength={400} disabled={busy}
                  onChange={e=>setReasons({...reasons,[c.id]:e.target.value})} />
              </label>}
            {admin && !c.own && c.status === "open" && (
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => void action("claim")}
              >
                Assign to me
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
              <ResponseForm key={c.id+":"+c.revision} initial={c.response} busy={busy} templates={templates}
                review={c.kind!=="support"||!!c.aiFlag}
                send={payload=>void run({action:"respond",id:c.id,revision:c.revision,...payload})} />
            )}
            {admin && c.assignedToMe && c.status==="assigned" && !c.aiFlag&&
              <form className="field" onSubmit={e=>{
                e.preventDefault();
                void run({action:"flag",id:c.id,revision:c.revision,reason:new FormData(e.currentTarget).get("flag")});
              }}>
                <label>AI answer concern<select name="flag">{flags.map(f=><option key={f}>{f}</option>)}</select></label>
                <button disabled={busy} className="btn secondary small">Flag AI answer</button>
              </form>}
            {admin && !c.own && c.status==="assigned"&&
              <details>
                <summary>Reassign request</summary>
                <form className="field" onSubmit={e=>{
                  e.preventDefault();
                  void run({action:"release",id:c.id,revision:c.revision,reason:new FormData(e.currentTarget).get("release")});
                }}>
                  <label>Reason for reassignment<input name="release" required minLength={4} maxLength={400}/></label>
                  <button disabled={busy} className="btn secondary small">Return to unassigned queue</button>
                </form>
              </details>}
            {admin && !c.own && !c.assignedToMe && c.status === "review" && (
              <div className="role-actions">
                <button
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => void action("return")}
                >
                  Return for revision
                </button>
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => void action("approve")}
                >
                  Approve response and close
                </button>
              </div>
            )}
          </article>
        );
      })}
    </details>
  );
}
