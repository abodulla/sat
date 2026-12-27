import { ApplicationError } from "../server/errors.ts";

export type ChatActor = {
  id: string;
  role?: string;
  requestedAccessRole?: string;
  staffRequest?: { status: string };
  emailVerifiedAt?: string;
  emailVerificationRequired?: boolean;
};
type Post = {
  id: string;
  author: string;
  text: string;
  at: string;
  privateReport?: boolean;
  clientId?: string;
  replyTo?: string;
  alias?: string;
  status: "pending" | "approved" | "reported" | "escalated" | "removed";
  reports: { by: string; reason: string; at: string }[];
  reviewedBy?: string;
  decisionAt?: string;
  sanction?: "remove" | "suspend";
  appeal?: "pending" | "upheld" | "granted";
  appealedAt?: string;
};
export type ChatState = {
  paused: boolean;
  posts: Post[];
  blocks: [string, string][];
  suspended: string[];
  changedBy?: string;
  coverage?: { moderator: string; until: number; privateReview?: boolean };
  audit?: { actor: string; action: string; at: string; postId?: string }[];
};
export const emptyChat = (): ChatState => ({
  paused: true,
  posts: [],
  blocks: [],
  suspended: [],
});
export function chatEligible(actor: ChatActor) {
  return (
    actor.role === "student" &&
    !actor.requestedAccessRole &&
    actor.staffRequest?.status !== "pending" &&
    Boolean(actor.emailVerifiedAt) &&
    !actor.emailVerificationRequired
  );
}
export function retainChat(state: ChatState, now: number, days: number) {
  if (!Number.isInteger(days) || days < 1 || days > 30)
    throw new ApplicationError("Invalid retention period.", 503);
  if (!state.coverage || state.coverage.until <= now || state.coverage.privateReview) state.paused = true;
  if (state.audit)
    state.audit = state.audit.filter(
      (e) => Date.parse(e.at) > now - 90 * 86400000,
    );
  state.posts = state.posts.filter((p) => {
    const hold =
      p.appeal === "pending" ||
      p.status === "escalated" ||
      p.status === "reported";
    const last = hold
      ? (p.appealedAt ?? p.reports.at(-1)?.at ?? p.decisionAt ?? p.at)
      : (p.decisionAt ?? p.at);
    if (Date.parse(last) > now - (hold ? 90 : days) * 86400000) return true;
    // The restriction remains in force after message retention expires.
    // Keep only its case reference so the student can still appeal it.
    if (p.sanction === "suspend" && p.appeal !== "granted" &&
        state.suspended.includes(p.author)) {
      p.text = "";
      p.reports = [];
      delete p.clientId;
      delete p.reviewedBy;
      return true;
    }
    return false;
  });
  return state;
}
// Older private interactions used a SHA-256 reference instead of a public
// message UUID. Both the marker and that legacy shape permanently exclude them.
function privateCase(post: Post) {
  return post.privateReport === true || /^[a-f0-9]{64}$/i.test(post.id);
}
function visible(state: ChatState, user: string, post: Post) {
  return (
    !privateCase(post) &&
    post.status === "approved" &&
    !state.suspended.includes(post.author) &&
    !state.blocks.some(
      ([a, b]) =>
        (a === user && b === post.author) || (a === post.author && b === user),
    )
  );
}
export function chatView(state: ChatState, actor: ChatActor) {
  const admin = actor.role === "admin";
  const suspended = state.suspended.includes(actor.id);
  if (!admin && !chatEligible(actor))
    throw new ApplicationError("Verified student access required.", 403);
  const posts = admin
    ? state.posts
        .filter((p) => p.status !== "removed")
        .sort((a, b) => {
          const priority = {
            escalated: 0,
            reported: 1,
            pending: 2,
            approved: 3,
            removed: 4,
          };
          return priority[a.status] - priority[b.status];
        })
    : state.paused || suspended
      ? []
      : state.posts.filter((p) => visible(state, actor.id, p)).slice(-50);
  return {
    paused: state.paused,
    suspended,
    cases: state.posts
      .filter(
        (p) =>
          p.status === "removed" &&
          (admin ? p.appeal === "pending" : p.author === actor.id && !!p.sanction),
      )
      .map((p) => ({
        id: p.id,
        at: p.decisionAt ?? p.at,
        ...(privateCase(p) ? {privateReport:true} : {}),
        sanction: p.sanction,
        appeal: p.appeal,
        ...(admin
          ? { text: p.text, reasons: p.reports.map((r) => r.reason) }
          : {}),
      })),
    ...(admin
      ? {
          audit: (state.audit ?? []).slice(-100).reverse(),
          coverage: state.coverage,
          assigned: state.coverage?.moderator === actor.id,
        }
      : {}),
    posts: posts.map((p) => ({
      alias:p.alias??"Student",
      ...(p.replyTo && posts.some(parent=>parent.id===p.replyTo)?{replyTo:p.replyTo}:{}),
      id: p.id,
      text: p.text,
      at: p.at,
      mine: p.author === actor.id,
      ...(admin
        ? { status: p.status, ...(privateCase(p) ? {privateReport:true} : {}), reasons: p.reports.map((r) => r.reason) }
        : {}),
    })),
  };
}
export function changeChat(
  state: ChatState,
  actor: ChatActor,
  input: Record<string, unknown>,
  id: string,
  at: string,
  closed = false,
  // Only trusted private-moderation callers supply this argument, never HTTP data.
  authorizedPrivatePost?: string,
): ChatState {
  const result = applyChange(state, actor, input, id, at, closed, authorizedPrivatePost);
  const action = String(input.action);
  if (action !== "send" || result.posts.some((p) => p.id === id)) {
    result.audit = [
      ...(result.audit ?? []),
      {
        actor: actor.id,
        action,
        at,
        ...(action === "send"
          ? { postId: id }
          : typeof input.postId === "string" &&
              state.posts.some((p) => p.id === input.postId)
            ? { postId: input.postId }
            : {}),
      },
    ].slice(-5000);
  }
  return result;
}
function applyChange(
  state: ChatState,
  actor: ChatActor,
  input: Record<string, unknown>,
  id: string,
  at: string,
  closed: boolean,
  authorizedPrivatePost?: string,
): ChatState {
  const { action } = input;
  if(closed && !(actor.role==="admin" ? ["review","pause","suspend","remove","uphold","grant","dismiss"].some(a=>a===action) : action==="appeal"))
    throw new ApplicationError("Community access is closed.",403);
  const post = state.posts.find((p) => p.id === input.postId);
  const now = Date.parse(at);
  if (!Number.isFinite(now)) throw new ApplicationError("Invalid time.", 400);
  const covered = state.coverage && state.coverage.until > now;
  if (actor.role === "admin") {
    if (action === "pause")
      return {
        ...state,
        paused: true,
        changedBy: actor.id,
        coverage: undefined,
      };
    if (action === "resume" || (closed && action==="review")) {
      if (covered && state.coverage?.moderator !== actor.id)
        throw new ApplicationError(
          "Another moderator is on duty. Pause before handover.",
          409,
        );
      return {
        ...state,
        paused: closed,
        changedBy: actor.id,
        coverage: { moderator: actor.id, until: now + 3600000, ...(closed?{privateReview:true}:{}) },
      };
    }
    if (!post || !covered || state.coverage?.moderator !== actor.id)
      throw new ApplicationError(
        "Only the assigned moderator may review this item.",
        403,
      );
    if (action === "dismiss") {
      if (!privateCase(post) || post.status === "removed")
        throw new ApplicationError("Choose an open private report.", 409);
      post.status = "removed";
      post.reviewedBy = actor.id;
      post.decisionAt = at;
      post.reports = [];
      post.text = "";
      delete post.sanction;
      return state;
    }
    if (privateCase(post) && (action === "approve" || action === "remove"))
      throw new ApplicationError("Private reports cannot be published or removed as messages.", 403);
    if (action === "uphold" || action === "grant") {
      if (post.appeal !== "pending" || post.status !== "removed")
        throw new ApplicationError("Choose a pending appeal.", 409);
      post.appeal = action === "grant" ? "granted" : "upheld";
      if (action === "grant") {
        if (
          post.sanction === "suspend" &&
          !state.posts.some(
            (p) =>
              p.author === post.author &&
              p.sanction === "suspend" &&
              p.appeal !== "granted",
          )
        )
          state.suspended = state.suspended.filter(
            (user) => user !== post.author,
          );
        if (privateCase(post)) post.text = "";
        else if (post.text) post.status = "pending";
        post.reports = [];
      } else post.text = "";
      post.decisionAt = at;
      post.reviewedBy = actor.id;
      return state;
    }
    if (
      post.status === "removed" ||
      (action === "approve" && post.status === "approved") ||
      !["approve", "remove", "suspend", "escalate"].includes(String(action)) ||
      typeof action !== "string"
    )
      throw new ApplicationError("Choose an open moderation item.", 403);
    post.reviewedBy = actor.id;
    post.decisionAt = at;
    if (action === "escalate") {
      post.status = "escalated";
      return state;
    }
    if (action === "approve") {
      post.status = "approved";
      return state;
    }
    if (action === "suspend" && !state.suspended.includes(post.author))
      state.suspended.push(post.author);
    post.status = "removed";
    post.sanction = action === "suspend" ? "suspend" : "remove";
    delete post.appeal;
    delete post.appealedAt;
    return state;
  }
  if (
    action === "appeal" &&
    chatEligible(actor) &&
    post?.author === actor.id &&
    post.status === "removed" &&
    !post.appeal &&
    post.sanction
  ) {
    post.appeal = "pending";
    post.appealedAt = at;
    return state;
  }
  if (!chatEligible(actor) || state.suspended.includes(actor.id))
    throw new ApplicationError("Verified student access required.", 403);
  if (action === "send") {
    if (state.paused || !covered)
      throw new ApplicationError("Student chat is paused.", 409);
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (
      !text ||
      text.length > 500 ||
      /@|(?:https?|ftp|mailto):|www\.|[\p{L}\p{N}-]+[.。｡][\p{L}]{2,}\b|(?:\d{1,3}\.){3}\d{1,3}|(?:\p{Nd}[\s().+-]*){7}/iu.test(
        text.normalize("NFKC").replace(/\p{Cf}/gu, ""),
      )
    )
      throw new ApplicationError(
        "Use up to 500 characters without links or contact information.",
        400,
      );
    if(input.replyTo!==undefined&&!state.posts.some(p=>p.id===input.replyTo&&visible(state,actor.id,p)))
      throw new ApplicationError("The original message is unavailable.",403);
    const clientId =
      typeof input.clientId === "string" ? input.clientId : undefined;
    if (clientId !== undefined && !/^[0-9a-f-]{36}$/i.test(clientId))
      throw new ApplicationError("Invalid message ID.", 400);
    const existing = state.posts.find(
      (p) =>
        p.author === actor.id &&
        ((clientId && p.clientId === clientId) ||
          (p.text === text && Date.parse(at) - Date.parse(p.at) < 30000)),
    );
    if (existing) {
      if ((existing.text !== text || existing.replyTo!==input.replyTo) && existing.status !== "removed")
        throw new ApplicationError("Message ID already used.", 409);
      return state;
    }
    // Never evict unresolved reports to accommodate new messages.
    if (state.posts.length >= 500) {
      const oldest = state.posts.findIndex(
        (p) =>
          p.status === "approved" ||
          (p.status === "removed" && p.sanction !== "suspend" && p.appeal === "upheld"),
      );
      if (oldest < 0)
        throw new ApplicationError("Moderation queue is full.", 503);
      state.posts.splice(oldest, 1);
    }
    state.posts.push({
      id,
      author: actor.id,
      alias:state.posts.find(p=>p.author===actor.id&&p.alias)?.alias??"Learner "+id.slice(0,8),
      ...(typeof input.replyTo==="string"?{replyTo:input.replyTo}:{}),
      ...(clientId ? { clientId } : {}),
      text,
      at,
      status: "pending",
      reports: [],
    });
    return state;
  }
  if (
    !post ||
    post.author === actor.id ||
    (action !== "report" && action !== "block") ||
    !(
      (authorizedPrivatePost===post.id && post.privateReport && post.status==="approved" &&
        !state.suspended.includes(post.author) &&
        !state.blocks.some(pair=>pair.includes(actor.id) && pair.includes(post.author))) ||
      visible(state, actor.id, post) ||
      post.reports.some((r) => r.by === actor.id)
    )
  )
    throw new ApplicationError("This action is unavailable.", 403);
  if (
    action === "report" &&
    state.blocks.some(([a, b]) => a === actor.id && b === post.author) &&
    !post.reports.some((r) => r.by === actor.id)
  )
    throw new ApplicationError("This action is unavailable.", 403);
  if (action === "block") {
    if (!state.blocks.some(([a, b]) => a === actor.id && b === post.author))
      state.blocks.push([actor.id, post.author]);
  } else {
    const reason = input.reason;
    if (
      typeof reason !== "string" ||
      ![
        "harassment",
        "personal information",
        "unsafe content",
        "spam",
      ].includes(reason)
    )
      throw new ApplicationError("Choose a report reason.", 400);
    if (!post.reports.some((r) => r.by === actor.id)) {
      post.reports.push({ by: actor.id, at, reason });
      post.status =
        reason === "unsafe content" || reason === "personal information"
          ? "escalated"
          : "reported";
    }
  }
  return state;
}
