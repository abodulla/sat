"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { BookOpen, ChevronLeft, ChevronRight, RefreshCcw, Users } from "lucide-react";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";

type ClassroomSummary = {
  id: string;
  name: string;
  instructorName: string;
  instructorEmail: string | null;
  createdAt: string;
  approvedStudents: number;
  pendingEnrollments: number;
  activities: number;
  submissionCount: number;
  revision:string;
  relationships:{reference:string;approved:number;pending:number}[];
  resolutions:import("@/lib/academy").RelationshipDecision[];
  management?:{center:string;status:string;scopes:string[]};
};

type DirectoryResponse = {
  classrooms: ClassroomSummary[];
  page: number;
  limit: number;
  hasMore: boolean;
  totalIndexed: number;
  note: string;
};

function RelationshipOptions({ room, disabled }: { room: ClassroomSummary; disabled: boolean }) {
  const [reference, setReference] = useState(room.management ? "" : room.relationships[0]?.reference);
  const enrollment = room.relationships.find(item => item.reference === reference);
  return <>
    <label>Enrollment reference
      <select disabled={disabled} name="reference" value={reference} onChange={event => setReference(event.target.value)}>
        {room.management && <option value="">Center management</option>}
        {room.relationships.map(item => <option key={item.reference} value={item.reference}>
          {item.reference} · {item.approved} approved · {item.pending} pending
        </option>)}
      </select>
    </label>
    <label>Decision
      {/* Never carry a destructive choice over to a different relationship. */}
      <select disabled={disabled} key={reference} name="action">
        <option value="uphold">Uphold relationship</option>
        {enrollment && enrollment.approved + enrollment.pending > 1 &&
          <option value="deduplicate">Consolidate duplicate enrollment</option>}
        {enrollment && <option value="remove">Remove disputed enrollment</option>}
        {!enrollment && room.management && room.management.status !== "revoked" &&
          <option value="revoke">Revoke center management</option>}
      </select>
    </label>
  </>;
}

/** Admin-only directory with aggregate metrics; never renders learner-level records. */
export function AdminClassroomsDirectoryPanel({accountId}:{accountId?:string|null}) {
  const ai = useContext(OverviewAI);
  const directoryHeading = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<DirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
    void request<DirectoryResponse>("/api/admin/classrooms?page=" + page)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Could not load classrooms.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, revision]);

  return (
    <section className="card" aria-label="Platform classroom directory">
      <div className="card-title">
        <div>
          <h3 ref={directoryHeading} tabIndex={-1}><BookOpen size={19} /> Platform classrooms</h3>
          <p className="muted">
            View classroom ownership and aggregate activity. Student identities, individual grades, answers, files, and private messages are not shown.
          </p>
        </div>
        <button
          className="btn secondary small"
          type="button"
          disabled={loading || !!saving}
          onClick={() => { directoryHeading.current?.focus(); setNotice(""); setRevision((value) => value + 1); }}
        >
          <RefreshCcw size={15} /> Refresh
        </button>
      </div>

      {notice && <p role="status">{notice}</p>}
      {error && <Alert>{error}</Alert>}
      {loading ? (
        <p className="muted" role="status">Loading classrooms…</p>
      ) : data?.classrooms.length ? (
        <div className="role-list">
          {data.classrooms.map((room) => (
            <article className="role-list-item" key={room.id}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>{room.name}</strong>
                <p style={{ margin: "4px 0", overflowWrap: "anywhere" }}>
                  Instructor: {room.instructorName}
                  {room.instructorEmail ? " · " + room.instructorEmail : ""}
                </p>
                <small className="muted">
                  Created {new Date(room.createdAt).toLocaleDateString("en-US")}
                </small>
                <div className="admin-classroom-metrics">
                  <div><span><Users size={13} /> Approved students</span><strong>{room.approvedStudents}</strong></div>
                  <div><span>Pending enrollments</span><strong>{room.pendingEnrollments}</strong></div>
                  <div><span>Assignments & quizzes</span><strong>{room.activities}</strong></div>
                  <div><span>Submissions</span><strong>{room.submissionCount}</strong></div>
                </div>
                <details style={{overflowWrap:"anywhere"}}>
                  <summary>Review relationships</summary>
                  {ai && !room.management && !room.relationships.length && (
                    <p className="muted">No enrollment or center management relationships to review.</p>
                  )}
                  {room.management && <p>{room.management.center} · {room.management.status} · {room.management.scopes.join(", ")}</p>}
                  {accountId && (room.management||room.relationships.length>0) && <form className="field" onSubmit={async e=>{
                    e.preventDefault();
                    if(saving)return;
                    const input=Object.fromEntries(new FormData(e.currentTarget));
                    if(!confirm("Record this decision for "+room.name+"? Removal ends access. Learning records are preserved."))return;
                    setSaving(room.id);setError("");setNotice("");
                    try{
                      await request("/api/admin/classrooms","POST",{...input,id:room.id,expected:room.revision,confirmed:true},{accountId});
                      setNotice("Decision recorded for "+room.name+".");
                      setRevision(r=>r+1);
                    }catch(e){setError((e as Error).message);}
                    finally{setSaving("");directoryHeading.current?.focus();}
                  }}>
                    <RelationshipOptions room={room} disabled={!!saving}/>
                    <label>Reason or case reference, without personal details<input disabled={!!saving} name="reason" minLength={8} maxLength={240} required/></label>
                    <button disabled={!!saving} className="btn secondary small">{saving===room.id?"Saving…":"Review decision"}</button>
                  </form>}
                  {room.resolutions.map((r,i)=><p key={i}>{new Date(r.at).toLocaleString("en-US")} · {r.action} · {r.reference??"Center"} · {r.reason} · {r.by.slice(0,8)}</p>)}
                </details>
              </div>
            </article>
          ))}
        </div>
      ) : data && (
        <p className="muted">No classrooms on this page.</p>
      )}

      <div className="role-actions" style={{ alignItems: "center", justifyContent: "space-between" }}>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || !!saving || page === 0}
          onClick={() => { directoryHeading.current?.focus(); setNotice(""); setPage((value) => Math.max(0, value - 1)); }}
        >
          <ChevronLeft size={16} /> Previous
        </button>
        <span className="muted" aria-live="polite">
          Page {page + 1}{data ? " · " + data.totalIndexed + " indexed" : ""}
        </span>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || !!saving || !data?.hasMore}
          onClick={() => { directoryHeading.current?.focus(); setNotice(""); setPage((value) => value + 1); }}
        >
          Next <ChevronRight size={16} />
        </button>
      </div>
      {data && <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>{data.note}</p>}
    </section>
  );
}
