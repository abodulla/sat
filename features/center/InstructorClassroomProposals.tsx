"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { displayDateTime } from "@/lib/client/format";
import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";
import { centerScopes,type CenterScope,type CenterProposalView } from "@/lib/domain/center-management";

export function InstructorClassroomProposals({
  onToast,
}: {
  onToast: (message: string, error?: boolean) => void;
}) {
  const [dates,setDates]=useState<Record<string,{until?:string;review?:string}>>({});
  const [items, setItems] = useState<CenterProposalView[]>([]);
  const [choices,choose]=useState<Record<string,CenterScope[]>>({});
  const key=(item:CenterProposalView)=>item.id+(item.management?.revision??"");
  const selected=(item:CenterProposalView)=>choices[key(item)]??item.management?.scopes??item.scopes??[...centerScopes];
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(()=>{
    const reload=()=>setVersion(v=>v+1);
    window.addEventListener("sat-review-saved",reload);
    return ()=>window.removeEventListener("sat-review-saved",reload);
  },[]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible")
        setVersion((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void request<{ proposals: CenterProposalView[] }>(
      "/api/center/instructor-proposals",
    )
      .then((result) => {
        if (active) {
          setItems(result.proposals);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) {
          setItems([]);
          setError(
            reason instanceof Error
              ? reason.message
              : "Teaching proposals could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);
  async function decide(
    item: CenterProposalView,
    action: "approve" | "decline" | "set-management",
    enabled?: boolean,
  ) {
    if(action==="approve"||enabled){
      const invalid=document.getElementById("grant-"+item.id)?.querySelector<HTMLInputElement>("input:invalid");
      if(invalid){invalid.reportValidity();return}
    }
    const values=dates[key(item)];
    const expiresAt=values?.until?new Date(values.until).getTime():item.management?.status==="active"?item.management.expiresAt:undefined;
    const reviewAt=values?.review?new Date(values.review).getTime():undefined;
    const datesInput={expiresAt,reviewAt,renewExpired:item.management?.expired===true};
    const message =
      action === "approve"
        ? `Approve ${item.name} for ${item.centerName}? This creates a new classroom assigned to you and grants these responsibilities: ${selected(item).join(", ")}. Your other classrooms, student answers, grades and private messages remain private.`
        : action === "decline"
          ? "Decline this classroom proposal? No classroom or enrollment will be created."
          : enabled
            ? "Grant "+selected(item).join(", ")+" for this classroom? Existing staff duties will need approval again."
            : "Revoke center management for this classroom? Teaching content, student memberships and progress will be preserved.";
    if (busy || !window.confirm(message+((action==="approve"||enabled)?"\n"+(expiresAt?"Expires "+displayDateTime(expiresAt):"No expiration")+(reviewAt?" · Review "+displayDateTime(reviewAt):" · Review in 90 days if still active"):""))) return;
    setBusy(true);
    try {
      await request(
        "/api/center/instructor-proposals",
        "POST",
        action === "set-management"
          ? {
              action,
              roomId: item.id,
              enabled,...datesInput,scopes:enabled?selected(item):undefined,
              expectedRevision: item.management?.revision,
            }
          : { action, proposalId: item.id,...datesInput,scopes:action==="approve"?selected(item):undefined },
      );
      window.dispatchEvent(new Event("sat-permissions-changed"));
      onToast(
        action === "approve"
          ? "Classroom approved and created."
          : action === "decline"
            ? "Classroom proposal declined."
            : enabled
              ? "Center management enabled."
              : "Center management revoked.",
      );
      setVersion((value) => value + 1);
    } catch (reason) {
      onToast(
        reason instanceof Error
          ? reason.message
          : "Could not update classroom permission.",
        true,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card family-insight">
      <div className="role-operation-section-head">
        <div>
          <h3>Center-managed classroom proposals</h3>
          <p>
            Choose the center’s responsibilities for each classroom. Only classes with Aggregate reports enabled appear in center reports. Students must acknowledge center access when they join.
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={loading || busy}
          onClick={() => setVersion((value) => value + 1)}
        >
          Refresh proposals
        </button>
      </div>
      {error && (
        <p role="alert" className="dash-warning">
          {error}
        </p>
      )}
      {loading && <p role="status">Loading classroom proposals…</p>}
      {!loading && !items.length && !error && (
        <p className="muted">No classroom proposals yet.</p>
      )}
      <div className="role-operation-cards">
        {!loading &&
          items.map((item) => (
            <article className="card consent-link-card" key={item.id}>
              <h4>{item.name}</h4>
              <p>
                {item.centerName} · {item.status}
                {item.status==="pending" && item.proposedBranch && " · Proposed branch: "+item.proposedBranch.name}
              </p>
              {item.description && <p>{item.description}</p>}
              {(item.status==="pending"||item.management) && <fieldset id={"grant-"+item.id}>
                <legend>Center responsibilities</legend>
                {centerScopes.map(scope=><label className="checkline" key={scope}>
                  <input type="checkbox" checked={selected(item).includes(scope)} disabled={busy}
                    onChange={e=>choose({...choices,[key(item)]:e.target.checked?[...selected(item),scope]:selected(item).filter(s=>s!==scope)})}/>
                  {{enrollment:"Enrollment and capacity",schedule:"Scheduling",attendance:"Attendance",reporting:"Aggregate reports"}[scope]}
                </label>)}
                {item.management?.expiresAt&&<p>Access deadline · {displayDateTime(item.management.expiresAt)}</p>}
                <label className="field">Set expiration (local time)<DateInput withTime value={dates[key(item)]?.until??""} onChange={until=>setDates({...dates,[key(item)]:{...dates[key(item)],until}})}/></label>
                <label className="field">Review on (local time)<DateInput withTime value={dates[key(item)]?.review??""} onChange={review=>setDates({...dates,[key(item)]:{...dates[key(item)],review}})}/></label>
                {item.management?.status==="active" && (choices[key(item)]||dates[key(item)]) && <button className="btn secondary small" type="button" disabled={!selected(item).length||busy||!item.connectionApproved}
                  onClick={()=>void decide(item,"set-management",true)}>Save responsibilities</button>}
              </fieldset>}
              {item.status === "pending" && (
                <div className="consent-link-actions">
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={busy || !item.connectionApproved || !selected(item).length}
                    onClick={() => void decide(item, "approve")}
                  >
                    Approve managed classroom
                  </button>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => void decide(item, "decline")}
                  >
                    Decline classroom
                  </button>
                </div>
              )}
              {!item.connectionApproved && (
                <p className="muted">
                  The center connection is inactive, so management is blocked.
                </p>
              )}
              {item.status === "approved" && !item.management && (
                <button
                  type="button"
                  className="btn secondary small"
                  disabled={busy || !item.connectionApproved || !selected(item).length}
                  onClick={() => void decide(item, "approve")}
                >
                  Finish classroom setup
                </button>
              )}
              {item.management && (
                <div className="consent-link-actions">
                  <span className="tag">
                    Management {item.management.expired?"expired":item.management.status}
                  </span>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={
                      busy ||
                      (item.management.status!=="active"&&!selected(item).length)||
                      (item.management.status !== "active" &&
                        !item.connectionApproved)
                    }
                    onClick={() =>
                      void decide(
                        item,
                        "set-management",
                        item.management?.status !== "active",
                      )
                    }
                  >
                    {item.management.status === "active"
                      ? "Revoke classroom management"
                      : "Enable classroom management"}
                  </button>
                </div>
              )}
            </article>
          ))}
      </div>
      <p className="muted">
        Revoking the overall center connection also blocks its classroom management. Per-class revocation preserves your teaching workspace and all student records.
      </p>
    </section>
  );
}
