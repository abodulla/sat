"use client";
import { useBranchPreferences } from "./BranchPreferences";
import { SponsoredSeats } from "@/features/center/SponsoredSeats";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, request } from "@/lib/client/api";
import type { ConsentLink } from "@/features/connections/types";
import type {
  CenterProposalView,
  ManagedClassroomView,
} from "@/lib/domain/center-management";
import { StaffAccess } from "./StaffAccess";
import { ManagedClassroomDetails } from "./ManagedClassroomDetails";

export function CenterManagedClassrooms({
  instructors,
  accountId,
  onToast,
}: {
  accountId: string;
  instructors: ConsentLink[];
  onToast: (message: string, error?: boolean) => void;
}) {
  const {value:sites}=useBranchPreferences(accountId);
  const [branchId,setBranchId]=useState("");
  const [proposals, setProposals] = useState<CenterProposalView[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [roomError, setRoomError] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [room, setRoom] = useState<ManagedClassroomView | null>(null);
  const [remaining,setRemaining]=useState<number|null>(null);
  useEffect(()=>{
    if(!room||remaining===null || remaining>2147483647)return;
    const timer=window.setTimeout(()=>{
      setRoom(null);
      setRoomError("Classroom access expired. Ask the instructor for a new approval.");
    },Math.max(0,remaining));
    return ()=>window.clearTimeout(timer);
  },[remaining,room]);
  const [stale, setStale] = useState(false);
  const requestId = useRef<string | null>(null);
  const actionInFlight = useRef(false);
  const roomHeading = useRef<HTMLHeadingElement>(null);
  const focusRequested = useRef(false);
  const availableInstructorId = instructors.some(
    (item) => item.id === instructorId,
  )
    ? instructorId
    : "";
  // A refreshed permission list must never redirect a draft to another teacher.
  const instructorUnavailable = Boolean(instructorId && !availableInstructorId);
  const canManage = (item: CenterProposalView) =>
    item.status === "approved" &&
    item.management?.status === "active" &&
    !item.management.expired &&
    item.connectionApproved &&
    instructors.some((instructor) => instructor.id === item.instructorId);
  const selected = proposals.find((item) => item.id === selectedId);
  const managementActive = selected && canManage(selected);
  useEffect(()=>{
    const reload=()=>setVersion(v=>v+1);
    window.addEventListener("sat-review-saved",reload);
    return ()=>window.removeEventListener("sat-review-saved",reload);
  },[]);
  useEffect(() => {
    if (focusRequested.current && roomHeading.current) {
      roomHeading.current.focus();
      focusRequested.current = false;
    }
  }, [room, managementActive]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!stale && document.visibilityState === "visible")
        setVersion((value) => value + 1);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [stale]);
  useEffect(() => {
    if (busy) return;
    let active = true;
    setLoading(true);
    void request<{ proposals: CenterProposalView[] }>("/api/center/classrooms","GET",undefined,{accountId})
      .then((result) => {
        if (active) {
          setProposals(result.proposals);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) {
          setProposals([]);
          setError(
            reason instanceof Error
              ? reason.message
              : "Managed classrooms are unavailable.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version, busy, accountId]);
  useEffect(() => {
    if (busy) return;
    let active = true;
    setRoom((previous) => (previous?.id === selectedId ? previous : null));
    setRoomError("");
    if (selectedId)
      void request<{ classroom: ManagedClassroomView;serverTime:number }>(
        "/api/center/classrooms/" + selectedId, "GET", undefined, { accountId },
      )
        .then((result) => {
          if (active) {
            setRoom(result.classroom);
            setRemaining(result.classroom.management.expiresAt?result.classroom.management.expiresAt-result.serverTime:null);
            setRoomError("");
          }
        })
        .catch((reason) => {
          if (active) {
            focusRequested.current = false;
            setRoom(null);
            setRoomError(
              reason instanceof Error
                ? reason.message
                : "Classroom access is unavailable.",
            );
          }
        });
    return () => {
      active = false;
    };
  }, [selectedId, version, busy, accountId]);
  const refresh = () => {
    setStale(false);
    setVersion((value) => value + 1);
  };
  async function propose(event: FormEvent) {
    event.preventDefault();
    if (actionInFlight.current || !availableInstructorId) return;
    actionInFlight.current = true;
    setBusy(true);
    try {
      requestId.current ??= crypto.randomUUID();
      await request("/api/center/classrooms", "POST", {
        action: "propose",
        idempotencyKey: requestId.current,
        instructorId: availableInstructorId,
        name,
        description,
        branchId:branchId||undefined,
      },{accountId});
      onToast(
        "Classroom proposed. The instructor must approve management before it is created.",
      );
      requestId.current = null;
      setName("");
      setBranchId("");
      setDescription("");
      refresh();
    } catch (reason) {
      onToast(
        reason instanceof Error
          ? reason.message
          : "Could not propose the classroom.",
        true,
      );
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }
  async function withdraw(item: CenterProposalView) {
    if (
      actionInFlight.current ||
      !window.confirm("Withdraw this pending classroom proposal?")
    )
      return;
    actionInFlight.current = true;
    setBusy(true);
    try {
      await request("/api/center/classrooms", "POST", {
        action: "withdraw",
        proposalId: item.id,
      });
      onToast("Classroom proposal withdrawn.");
      refresh();
    } catch (reason) {
      onToast(
        reason instanceof Error
          ? reason.message
          : "Could not withdraw the proposal.",
        true,
      );
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }
  async function save(
    payload: Record<string, unknown>,
    expectedRevision?: string,
  ) {
    if (
      actionInFlight.current ||
      stale ||
      !room ||
      !managementActive ||
      room.id !== selectedId
    )
      return false;
    actionInFlight.current = true;
    setBusy(true);
    try {
      const result = await request<{ classroom: ManagedClassroomView;serverTime:number }>(
        "/api/center/classrooms/" + room.id,
        "POST",
        { ...payload, expectedRevision: expectedRevision ?? room.revision },{accountId},
      );
      setRoom(result.classroom);
      setRemaining(result.classroom.management.expiresAt?result.classroom.management.expiresAt-result.serverTime:null);
      if(payload.action==="staff")window.dispatchEvent(new Event("sat-permissions-changed"));
      onToast("Classroom records saved.");
      return true;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        setRoom(null);
        setRoomError(reason.message);
      } else if (!(reason instanceof ApiError) || reason.status !== 400)
        setStale(true);
      onToast(
        reason instanceof Error
          ? reason.message
          : "Could not save the classroom records.",
        true,
      );
      return false;
    } finally {
      actionInFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <section className="card family-insight">
        <div className="role-operation-section-head">
          <div>
            <h3>Center-managed classrooms</h3>
            <p>
              Instructors approve enrollment, scheduling, attendance and reporting for each class. Students see what the center can manage before requesting enrollment.
            </p>
          </div>
          <button
            type="button"
            className="btn secondary"
            disabled={busy || loading}
            onClick={refresh}
          >
            Refresh managed classes
          </button>
        </div>
        {error && (
          <p className="dash-warning" role="alert">
            {error}
          </p>
        )}
        {loading && <p role="status">Loading center classrooms…</p>}
        <div className="role-operation-cards">
          {!loading &&
            proposals.map((item) => (
              <article className="card consent-link-card" key={item.id}>
                <h4>{item.name}</h4>
                <p>
                  {item.instructorName} · {item.status}
                  {item.status==="pending" && item.proposedBranch && " · "+item.proposedBranch.name}
                  {item.management
                    ? " · Management " + item.management.status
                    : ""}
                </p>
                {item.status === "pending" && (
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => void withdraw(item)}
                  >
                    Withdraw classroom proposal
                  </button>
                )}
                {canManage(item) && (
                  <button
                    type="button"
                    className="btn primary small"
                    disabled={busy}
                    onClick={() => {
                      if (selectedId === item.id && roomHeading.current)
                        roomHeading.current.focus();
                      else focusRequested.current = true;
                      setSelectedId(item.id);
                      setStale(false);
                      setVersion((value) => value + 1);
                    }}
                  >
                    Manage classroom
                  </button>
                )}
                {!item.connectionApproved && (
                  <p className="muted">
                    The instructor connection is inactive. Classroom management is unavailable.
                  </p>
                )}
                {item.status === "approved" && !item.management && (
                  <p className="muted">
                    The instructor can finish interrupted classroom setup from Center Invitations.
                  </p>
                )}
                {item.management?.status === "revoked" && (
                  <p className="muted">
                    Management access has {item.management.expired?"expired":"been revoked"}. The instructor retains the classroom and student records.
                  </p>
                )}
              </article>
            ))}
        </div>
        {!loading && !error && !proposals.length && (
          <p className="muted">
            No classroom proposals yet.
          </p>
        )}
        <details className="center-proposal-details">
          <summary>Propose a classroom</summary>
          {!instructors.length && (
            <p>Connect an instructor before proposing a classroom.</p>
          )}
          {instructorUnavailable && (
            <p role="alert">
              The selected instructor is no longer connected. Choose a connected
              instructor before sending this proposal.
            </p>
          )}
          <form onSubmit={propose} className="center-classroom-proposal">
            <label className="field">
              <span>Responsible instructor</span>
              <select
                required
                disabled={busy || !instructors.length}
                value={availableInstructorId}
                onChange={(event) => {
                  setInstructorId(event.target.value);
                  requestId.current = null;
                }}
              >
                <option value="">
                  {instructors.length
                    ? "Choose an instructor"
                    : "Connect an instructor first"}
                </option>
                {instructors.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name ? `${item.name} · ${item.email}` : item.email}
                  </option>
                ))}
              </select>
            </label>
            {!!sites?.branches.length && <label className="field">
              Proposed branch
              <select value={branchId} disabled={busy} onChange={e=>{setBranchId(e.target.value);requestId.current=null;}}>
                <option value="">Unassigned</option>
                {sites.branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <small>Confirm placement in Center Calendar after approval.</small>
            </label>}
            <label className="field">
              <span>New classroom name</span>
              <input
                required
                minLength={3}
                maxLength={85}
                disabled={busy}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  requestId.current = null;
                }}
              />
            </label>
            <label className="field">
              <span>Classroom description</span>
              <textarea
                maxLength={500}
                disabled={busy}
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  requestId.current = null;
                }}
              />
            </label>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || !availableInstructorId}
            >
              Propose managed classroom
            </button>
          </form>
        </details>
      </section>
      {managementActive && !roomError && room?.id !== selectedId && (
        <p role="status">Loading classroom records…</p>
      )}
      {roomError && (
        <p className="dash-warning" role="alert">
          {roomError}
        </p>
      )}
      {room && room.id === selectedId && managementActive && room.scopes.includes("enrollment") && !stale && <SponsoredSeats key={"seats:"+room.id} room={room} accountId={accountId}/>}
      {room && room.id === selectedId && managementActive && room.scopes.some(s=>s!=="reporting") && !stale && <StaffAccess key={"staff:"+room.id} room={room} instructors={instructors} busy={busy} onSave={save}/>}
      {room && room.id === selectedId && managementActive && (
        <ManagedClassroomDetails
          key={room.id}
          room={room}
          headingRef={roomHeading}
          busy={busy}
          stale={stale}
          onSave={save}
          onRefresh={refresh}
        />
      )}
    </>
  );
}
