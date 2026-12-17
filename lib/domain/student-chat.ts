import { ApplicationError } from "../server/errors.ts";

export type ChatActor = {
  id: string;
  role?: string;
  requestedAccessRole?: string;
  staffRequest?:{status:string};
  emailVerifiedAt?: string;
  emailVerificationRequired?: boolean;
};
type Post = {
  id: string;
  author: string;
  text: string;
  at: string;
  clientId?:string;
  status: "pending" | "approved" | "reported" | "escalated" | "removed";
  reports: { by: string; reason: string; at: string }[];
  reviewedBy?: string;
};
export type ChatState = {
  paused: boolean;
  posts: Post[];
  blocks: [string, string][];
  suspended: string[];
  changedBy?: string;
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
    !actor.requestedAccessRole && actor.staffRequest?.status!=="pending" &&
    Boolean(actor.emailVerifiedAt) &&
    !actor.emailVerificationRequired
  );
}
export function retainChat(state:ChatState, now:number, days:number){
  if(!Number.isInteger(days)||days<1||days>30) throw new ApplicationError("Invalid retention period.",503);
  state.posts=state.posts.filter(p=>{
    const hold=p.status==="escalated" || p.status==="reported";
    const last=hold ? p.reports.at(-1)?.at??p.at : p.at;
    return Date.parse(last)>now-(hold?90:days)*86400000;
  });
  return state;
}
function visible(state: ChatState, user: string, post: Post) {
  return (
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
  if (!admin && (!chatEligible(actor) || state.suspended.includes(actor.id)))
    throw new ApplicationError("Verified student access required.", 403);
  const posts = admin
    ? state.posts.filter(p=>p.status!=="removed").sort((a,b)=>{
        const priority={escalated:0,reported:1,pending:2,approved:3,removed:4};
        return priority[a.status]-priority[b.status];
      })
    : state.paused
      ? []
      : state.posts.filter((p) => visible(state, actor.id, p)).slice(-50);
  return {
    paused: state.paused,
    posts: posts.map((p) => ({
      id: p.id,
      text: p.text,
      at: p.at,
      mine: p.author === actor.id,
      ...(admin
        ? { status: p.status, reasons: p.reports.map((r) => r.reason) }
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
): ChatState {
  const { action } = input;
  const post = state.posts.find((p) => p.id === input.postId);
  if (actor.role === "admin") {
    if (action === "pause" || action === "resume")
      return { ...state, paused: action === "pause", changedBy: actor.id };
    if (
      !post ||
      post.status==="removed" || (action==="approve" && post.status==="approved") ||
      (action !== "approve" && action !== "remove" && action !== "suspend" && action!=="escalate")
    )
      throw new ApplicationError("Choose an open moderation item.", 403);
    if(action==="escalate"){
      post.status="escalated";post.reviewedBy=actor.id;
      return state;
    }
    if (action === "suspend" && !state.suspended.includes(post.author))
      state.suspended.push(post.author);
    post.status = action === "approve" ? "approved" : "removed";
    if(post.status==="removed")post.text="";
    post.reviewedBy = actor.id;
    return state;
  }
  if (!chatEligible(actor) || state.suspended.includes(actor.id))
    throw new ApplicationError("Verified student access required.", 403);
  if (action === "send") {
    if (state.paused)
      throw new ApplicationError("Student chat is paused.", 409);
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (
      !text ||
      text.length > 500 ||
      /@|https?:|www\.|(?:\p{Nd}[\s().+-]*){7}/iu.test(text.normalize("NFKC").replace(/\p{Cf}/gu, ""))
    )
      throw new ApplicationError(
        "Use up to 500 characters without links or contact information.",
        400,
      );
    const clientId=typeof input.clientId==="string"?input.clientId:undefined;
    if(clientId!==undefined&&!/^[0-9a-f-]{36}$/i.test(clientId)) throw new ApplicationError("Invalid message ID.",400);
    const existing=state.posts.find(p=>p.author===actor.id && (
      (clientId && p.clientId===clientId) ||
      (p.text===text && Date.parse(at)-Date.parse(p.at)<30000)));
    if(existing){
      if(existing.text!==text && existing.status!=="removed") throw new ApplicationError("Message ID already used.",409);
      return state;
    }
    // Never evict unresolved reports to accommodate new messages.
    if (state.posts.length >= 500) {
      const oldest = state.posts.findIndex(
        (p) => p.status === "removed" || p.status === "approved",
      );
      if (oldest < 0)
        throw new ApplicationError("Moderation queue is full.", 503);
      state.posts.splice(oldest, 1);
    }
    state.posts.push({
      id,
      author: actor.id,
      ...(clientId?{clientId}:{}),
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
      visible(state, actor.id, post) ||
      post.reports.some((r) => r.by === actor.id)
    )
  )
    throw new ApplicationError("This action is unavailable.", 403);
  if(action==="report" && state.blocks.some(([a,b])=>a===actor.id&&b===post.author) && !post.reports.some(r=>r.by===actor.id))
    throw new ApplicationError("This action is unavailable.",403);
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
      post.status = reason==="unsafe content"||reason==="personal information"?"escalated":"reported";
    }
  }
  return state;
}
