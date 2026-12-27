import type { Classroom } from "../academy.ts";
import { releasedWork } from "./teaching-evidence.ts";
import { independent } from "./academic-evidence.ts";
import { reviewSkill, skillLabel } from "./review-skill.ts";
import {
  changeChat,
  chatView,
  retainChat,
  type ChatActor,
  type ChatState,
} from "./student-chat.ts";
import { reject } from "../server/errors.ts";

// Only controlled labels and totals may cross the provider boundary.
export function classSources(room: Classroom) {
  const sources = new Map<
    string,
    {
      skill: string;
      topic: string;
      correct: number;
      responses: number;
      assignments: Set<string>;
    }
  >();
  for (const row of releasedWork(room))
    for (const q of row.review) {
      const skill = reviewSkill(q);
      if (!skill || !independent(q)) continue;
      const item = sources.get(skill) ?? {
        skill,
        topic: skillLabel(skill)!,
        correct: 0,
        responses: 0,
        assignments: new Set<string>(),
      };
      item.responses++;
      if (q.isCorrect) item.correct++;
      item.assignments.add(row.assignmentId);
      sources.set(skill, item);
    }
  return [...sources.values()].map(({ assignments, ...facts }) => ({
    ...facts,
    titles: room.assignments
      .filter((a) => assignments.has(a.id))
      .map((a) => a.title),
  }));
}

// The server supplies the current room owner. Moderation authority is confined
// to this room's isolated queue; public chat configuration is never changed.
export function classQuestions(
  state: ChatState,
  owner: string,
  actor: ChatActor,
  input?: Record<string, unknown>,
  id = "",
  now = Date.now(),
) {
  const moderator = actor.id === owner && actor.role === "instructor";
  if (!moderator && actor.role !== "student")
    reject("Classroom access required.", 403);
  const viewer = moderator ? { id: owner, role: "admin" } : actor;
  retainChat(state, now, 30);
  if (input) {
    const actions = moderator
      ? ["resume", "pause", "approve", "remove", "suspend", "uphold", "grant"]
      : ["send", "block", "report", "appeal"];
    if (
      typeof input.action !== "string" ||
      !actions.includes(input.action) ||
      input.replyTo !== undefined
    )
      reject("This action is unavailable.", 403);
    state = changeChat(state, viewer, input, id, new Date(now).toISOString());
  }
  const { posts, cases, paused, suspended } = chatView(state, viewer);
  return {
    state,
    view: {
      paused,
      suspended,
      cases,
      posts: posts.map(({ id, text, mine, ...rest }) => ({
        id,
        text,
        mine,
        status: rest.status,
        reasons: rest.reasons,
      })),
    },
  };
}
