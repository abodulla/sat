"use client";
import { MonthlyReports } from "@/features/parent/AcademicFamily";
import { FamilyBoard } from "@/features/parent/FamilyBoard";
import {DateInput} from "@/components/molecules/DateInput";
import { displayDateTime } from "@/lib/client/format";
import type { ConsentLink } from "./types";
import { useState } from "react";
import { RefreshCcw, UserRoundCheck, UserRoundX } from "lucide-react";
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
          ". " +
          (selected.assignments
            ? selected.scores
              ? "Assignment summaries include numeric results."
              : "Assignment summaries exclude numeric results."
            : "Classroom assignments stay private.")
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
          <h2>{parent ? "Parent Connections" : "Center Invitations"}</h2>
          <p>
            {parent
              ? "Only approve a parent you recognize. Choose what to share and when access ends. Answers, notes and saved questions stay private."
              : "A connection lets a center propose classes without seeing classroom data. Approve each responsibility separately. Aggregate reports share class totals, attendance counts and session dates. Individual grades and answers stay private."}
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
                  <fieldset className="guardian-sharing">
                    <legend>Share with this guardian</legend>
                    {guardianScopes.map((scope) => (
                      <div key={scope}>
                      <label className="assignment-sharing-choice">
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
                    <SharingPreview permissions={(item.status === "approved" ? item.permissions : choices[choiceKey(item)]) ?? privatePermissions} />
                  </fieldset>
                )}
              {parent && item.status === "approved" && item.updatedAt && (
                <FamilyBoard
                  key={[accountId,item.id,item.updatedAt].join(":")}
                  student
                  accountId={accountId}
                  learner={accountId}
                  guardian={item.id}
                  recipient={item.name || item.email}
                  revision={item.updatedAt}
                />
              )}
              {parent && item.status==="approved" && item.updatedAt && (item.permissions?.scores||item.permissions?.activity||item.permissions?.assignments) &&
                <MonthlyReports key={[accountId,item.id,item.updatedAt,JSON.stringify(item.permissions)].join(":")} student accountId={accountId} link={item}/>}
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

function SharingPreview({ permissions: p }: { permissions: GuardianPermissions }) {
  return (
    <div aria-live="polite">
      <ul>
        {p.scores && <li>Recorded score history, goal, accuracy, practice estimates and topic performance.</li>}
        {p.activity && <li>Practice time and counts, completed exams and task totals.</li>}
        {p.assignments && (
          <li>Classroom work, individual deadlines, status and released feedback summaries.
            {p.scores ? " Released numeric results are included." : " Numeric results stay private."}
          </li>
        )}
        {p.activity && p.assignments && p.scores && <li>Shared follow-up lessons and independent mastery milestones.</li>}
        {p.attendance && <li>Recorded attendance and corrections. Unmarked days are not absences.</li>}
        {p.calendar && <li>Planned study dates, task counts and classroom events.</li>}
        {p.calendar && p.assignments && <li>Family meetings and instructor contact are available.</li>}
      </ul>
      <small>Private notes, student messages and AI conversations stay private. Assignment results require both assignments and scores.</small>
    </div>
  );
}
