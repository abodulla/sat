"use client";
import {DateInput} from "@/components/molecules/DateInput";
import { displayDateTime } from "@/lib/client/format";
import type { ConsentLink } from "./types";
import { useState } from "react";
import { RefreshCcw, ShieldCheck, UserRoundCheck, UserRoundX } from "lucide-react";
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
  const { links, loading, loadFailed, error, busy, refresh, mutate } = useConsentLinks(
    kind,
    onToast,
    accountId,
  );

  const parent = kind === "parent";
  const [choices, setChoices] = useState<Record<string, GuardianPermissions>>(
    {},
  );
  const [invalid,setInvalid]=useState<Record<string,boolean>>({});
  const [deadlines,setDeadlines]=useState<Record<string,string>>({});
  const limits=(item:ConsentLink)=>Object.fromEntries(guardianScopes.flatMap(scope=>{
    const value=deadlines[choiceKey(item)+scope];
    return value && choices[choiceKey(item)]?.[scope]?[[scope,Date.parse(value)]]:[];
  }));
  // A new request from the same guardian starts with every category private.
  const choiceKey = (item: { id: string; requestedAt: string }) =>
    JSON.stringify([accountId, item.id, item.requestedAt]);
  const decide = (
    action: "approve" | "decline" | "revoke",
    item: ConsentLink,
  ) => {
    const { id } = item;
    const selected = choices[choiceKey(item)] ?? privatePermissions;
    const detail =
      action === "approve" && parent
        ? " Shared categories: " +
          (guardianScopes.filter((scope) => selected[scope]).join(", ") ||
            "none") +
          "."
        : action === "approve" && !parent
          ? " The center can propose classes. Sharing reports or managing a classroom requires separate approval."
        : action === "revoke" && !parent
          ? " This stops classroom summary sharing and all center management for classrooms assigned to you. Student enrollment and teaching records are preserved."
          : "";
    if (
      !window.confirm(
        "Confirm " +
          action +
          " for this " +
          (parent ? "parent" : "learning center") +
          " (" + item.email + ")?" +
          detail,
      )
    )
      return;
    void mutate(action, {
      requesterId: id,expected:item.updatedAt,
      ...(parent && action === "approve" ? { permissions: selected, expires:limits(item) } : {}),
    });
  };
  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">
            {(parent ? "STUDENT ACCOUNT" : "INSTRUCTOR ACCOUNT") + " / PRIVACY"}
          </span>
          <h2>{parent ? "Parent Connections" : "Center Invitations"}</h2>
          <p>
            {parent
              ? "Choose what each parent may see. You can stop sharing at any time."
              : "Connecting lets a center propose classes. You decide what it can do in each classroom separately."}
          </p>
        </div>
        <button
          className="btn secondary"
          type="button"
          onClick={refresh}
          disabled={busy || loading}
        >
          <RefreshCcw size={16} /> Refresh
        </button>
      </header>
      <section className="card consent-safety-intro">
        <ShieldCheck size={19} />
        <div>
          <strong>Approval is always your decision.</strong>
          <p>
            {parent
              ? "Only connect with a parent or guardian you recognize. No answers, personal notes or saved questions are shared."
              : "A connection shares no classroom data. Select Aggregate reports for a classroom to share its activity totals, attendance counts and session dates. Individual grades and answers stay private."}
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
          Loading connection requests…
        </p>
      )}
      {!loading && !loadFailed && links.length === 0 && (
        <p className="card role-operation-status">
          {parent
            ? "No parents have requested access yet. A parent can request a connection using your SAT Studio email."
            : "No centers have invited you. A center can send an invitation to your registered instructor email."}
        </p>
      )}
      {!loading && !loadFailed && links.length > 0 && (
        <div className="role-operation-cards">
          {links.map((item) => (
            <article className="card consent-link-card" key={item.id}>
              <div className="consent-link-primary">
                <span className="role-operation-avatar" aria-hidden="true">
                  {(item.name ?? item.email).slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <strong dir="auto">{item.name || item.email}</strong>
                  {item.name && <small dir="ltr">{item.email}</small>}
                  <small>
                    Requested{" "}
                    {new Date(item.requestedAt).toLocaleDateString("en-US")}
                  </small>
                </div>
                <span className={"consent-status " + item.status}>
                  {item.status}
                </span>
              </div>
              {parent &&
                (item.status === "pending" || item.status === "approved") && (
                  <fieldset>
                    <legend>Share with this guardian</legend>
                    {guardianScopes.map((scope) => (
                      <div key={scope}>
                      <label className="checkline">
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
                                requesterId: item.id,expected:item.updatedAt,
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
                        {
                          {
                            scores: "Scores and accuracy",
                            activity: "Practice and task activity",
                            assignments:
                              "Assignment titles, deadlines and status",
                            attendance: "Class attendance",
                            calendar: "Study calendar",
                          }[scope]
                        }
                      </label>
                      {(item.status==="approved"?item.permissions:choices[choiceKey(item)])?.[scope] &&
                        <div className="field">
                          <label>Share {scope} until (optional, local time)
                            <DateInput withTime disabled={busy}
                              onInvalidChange={bad=>setInvalid(old=>!!old[choiceKey(item)+scope]===bad?old:{...old,[choiceKey(item)+scope]:bad})}
                              value={deadlines[choiceKey(item)+scope]??""}
                              onChange={value=>setDeadlines({...deadlines,[choiceKey(item)+scope]:value})}/>
                          </label>
                          {item.status==="approved" && <>
                            <small>{item.expires?.[scope] ? "Ends "+displayDateTime(item.expires[scope]!) : "No expiry"}</small>
                            <button type="button" className="btn secondary small"
                              disabled={busy||invalid[choiceKey(item)+scope]||(!deadlines[choiceKey(item)+scope]&&!item.expires?.[scope])}
                              onClick={()=>{const key=choiceKey(item)+scope;
                                void mutate("sharing",{requesterId:item.id,expected:item.updatedAt,enabled:true,scope,
                                  ...(deadlines[key]?{expiresAt:Date.parse(deadlines[key])}:{})}).then(ok=>{if(ok)setDeadlines(old=>({...old,[key]:""}));});
                              }}>{deadlines[choiceKey(item)+scope]?"Set expiry":"Remove expiry"}</button>
                          </>}
                        </div>}
                      </div>
                    ))}
                    <p>Guardian preview · {guardianScopes.filter(scope=>(item.status==="approved"?item.permissions:choices[choiceKey(item)])?.[scope]).join(", ")||"No learning records"}</p>
                    <small>
                      Private notes, messages and AI conversations stay private.
                      Assignment results require both assignments and scores.
                    </small>
                  </fieldset>
                )}
              {parent && !!item.history?.length && <details><summary>Sharing history</summary>
                {item.history.slice().reverse().map((entry,i)=><p key={i}>{displayDateTime(entry.at)} · {entry.action} {entry.scope??entry.shared?.join(", ")} {entry.until?" · "+displayDateTime(entry.until):""}</p>)}
              </details>}
              <div className="consent-link-actions">
                {item.status === "pending" && (
                  <>
                    <button
                      type="button"
                      className="btn primary small"
                      disabled={busy||guardianScopes.some(s=>choices[choiceKey(item)]?.[s]&&invalid[choiceKey(item)+s])}
                      onClick={() => decide("approve", item)}
                    >
                      <UserRoundCheck size={15} /> Approve
                    </button>
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={busy}
                      onClick={() => decide("decline", item)}
                    >
                      <UserRoundX size={15} /> Decline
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
                    Revoke access
                  </button>
                )}
                {item.status !== "approved" && item.status !== "pending" && (
                  <small className="muted">This connection is inactive.</small>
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
