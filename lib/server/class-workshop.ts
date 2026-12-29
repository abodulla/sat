import "server-only";
import { randomUUID, createHash } from "node:crypto";
import type { Classroom } from "../academy";
import { editClassroom, getRoomForUser } from "../classrooms";
import { classQuestions, classSources } from "../domain/class-workshop";
import { emptyChat, type ChatState } from "../domain/student-chat";
import {
  announcementDraft,
  publishAnnouncement,
} from "../domain/classroom-announcements";
import type { Account } from "../cloud";
import { classroomRole, requireClassroomOwner } from "./classroom-access";
import { requireFeature } from "./entitlements/http";
import { confirmActor } from "./ai-requests";
import { reject } from "./errors";
import { rateLimited } from "../cloud";

type Draft = {
  id: string;
  source: string;
  kind: "lesson" | "quiz";
  text: string;
  topic: string;
};
type Room = Classroom & {
  classQuestions?: ChatState;
  teachingDrafts?: Record<string, Draft>;
};
type Input = Record<string, unknown>;
export function sources(room: Room) {
  return classSources(room).map((row) => ({
    ...row,
    source: createHash("sha256")
      .update(JSON.stringify([room.id, row]))
      .digest("hex"),
  }));
}
export async function teachingContext(user: Account, raw: Input) {
  const id = raw.classroom;
  if (typeof id !== "string" || !/^[a-f\d-]{36}$/i.test(id))
    reject("Choose a classroom.");
  const { room } = await getRoomForUser(id, user);
  requireClassroomOwner(room, user);
  await requireFeature(user, "analytics.advanced");
  const row = sources(room).find((s) => s.source === raw.source);
  if (!row)
    reject("The class evidence has changed. Refresh and try again.", 409);
  const { topic, correct, responses } = row;
  return { facts: { topic, correct, responses }, stamp: row.source };
}

function drafts(room: Room, user: Account, input?: Input) {
  requireClassroomOwner(room, user);
  const rows = sources(room);
  const all = (room.teachingDrafts ??= {});
  const current = all[user.id];
  if (input) {
    if ((current?.id ?? null) !== input.expected)
      reject("The draft has changed. Reload it first.", 409);
    if (input.action === "save") {
      const row = rows.find((s) => s.source === input.source);
      if (!row) reject("Refresh the class evidence first.", 409);
      const { kind, text } = input;
      if (
        (kind !== "quiz" && kind !== "lesson") ||
        typeof text !== "string" ||
        text.trim().length < 4 ||
        text.length > 1500
      )
        reject("Enter a lesson or quiz of 4–1500 characters.");
      all[user.id] = {
        id: randomUUID(),
        kind,
        text: text.trim(),
        source: row.source,
        topic: row.topic,
      };
    } else if (current && input.action === "discard") delete all[user.id];
    else if (
      current &&
      input.action === "publish" &&
      input.confirmed === true
    ) {
      if (!rows.some((s) => s.source === current.source))
        reject("Review the updated class evidence before publication.", 409);
      try {
        const content = announcementDraft(
          (current.kind === "lesson" ? "Lesson" : "Practice quiz") +
            " · " +
            current.topic,
          current.text,
        );
        room.announcements = publishAnnouncement(room.announcements ?? [], {
          ...content,
          id: current.id,
          pinned: false,
          authorName: user.name.slice(0, 60),
          createdAt: new Date().toISOString(),
        });
      } catch (e) {
        reject((e as Error).message, 409);
      }
      delete all[user.id];
    } else reject("Select a draft action.");
  }
  return { sources: rows, draft: all[user.id] ?? null };
}
type View =
  ReturnType<typeof drafts> | ReturnType<typeof classQuestions>["view"];
export async function workshop(
  id: string,
  user: Account,
  board: boolean,
  input?: Input,
) {
  if (input && (await rateLimited("class-workshop:" + user.id, 90, 3600)))
    reject("Too many changes. Try later.", 429);
  const post = randomUUID();
  return editClassroom<View>(
    id,
    async (room: Room) => {
      if (!classroomRole(room, user)) reject("Classroom access required.", 403);
      if (board) {
        const { state, view } = classQuestions(
          room.classQuestions ?? emptyChat(),
          room.teacherId,
          user,
          input,
          post,
        );
        room.classQuestions = state;
        return { changed: !!input, result: view };
      }
      requireClassroomOwner(room, user);
      await requireFeature(user, "analytics.advanced");
      return { changed: !!input, result: drafts(room, user, input) };
    },
    async (room) => {
      if (!classroomRole(room, await confirmActor(user)))
        reject("Access changed.", 403);
    },
  );
}
