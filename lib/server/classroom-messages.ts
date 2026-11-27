import "server-only";
import { randomUUID } from "node:crypto";
import { kvGet, kvSetNX, rateLimited, type Account } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import {
  appendDirectMessage,
  markDirectMessagesRead,
  unreadDirectMessageCount,
  validateDirectMessage,
  type ClassroomMessageThread,
} from "@/lib/domain/classroom-messages";
import { getRoomForUser } from "@/lib/classrooms";
import { ApplicationError } from "@/lib/server/errors";

const threadKey = (roomId: string, studentId: string) =>
  `classroom-messages:${roomId}:${studentId}`;

async function updateThread<T>(
  roomId: string,
  studentId: string,
  change: (current: ClassroomMessageThread | null) => { result: T; next?: ClassroomMessageThread },
): Promise<T> {
  return retryAtomicUpdate(
    () => kvGet<ClassroomMessageThread>(threadKey(roomId, studentId)),
    change,
    (previous, next) =>
      previous === null
        ? kvSetNX(threadKey(roomId, studentId), next)
        : kvCompareAndSet(threadKey(roomId, studentId), previous, next),
  );
}

async function approvedStudent(roomId: string, studentId: string) {
  const { room } = await getRoomForUser(roomId, { id: studentId, role: "student" });
  const member = room.members.find((entry) => entry.id === studentId);
  if (!member) throw new ApplicationError("This student is not enrolled in the classroom.", 403);
  return { room, member };
}

export async function listClassroomMessageThreads(roomId: string, user: Account) {
  const { room, role } = await getRoomForUser(roomId, user);
  if (role !== "teacher")
    throw new ApplicationError("Only the classroom instructor can view the class inbox.", 403);
  const threads = await Promise.all(
    room.members.map((member) => kvGet<ClassroomMessageThread>(threadKey(roomId, member.id))),
  );
  return threads
    .filter((thread): thread is ClassroomMessageThread => Boolean(thread?.messages.length))
    .map((thread) => ({
      studentId: thread.studentId,
      studentName: thread.studentName,
      lastMessage: thread.messages.at(-1)!,
      unreadCount: unreadDirectMessageCount(thread, user.id),
      updatedAt: thread.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getClassroomMessageThread(
  roomId: string,
  user: Account,
  requestedStudentId?: string,
) {
  const { room, role } = await getRoomForUser(roomId, user);
  const studentId = role === "student" ? user.id : requestedStudentId;
  if (!studentId || !/^[a-f\d-]{36}$/i.test(studentId))
    throw new ApplicationError("Choose a valid classroom student.", 400);
  const member = room.members.find((entry) => entry.id === studentId);
  if (!member) throw new ApplicationError("This student is not enrolled in the classroom.", 403);
  const thread = await kvGet<ClassroomMessageThread>(threadKey(roomId, studentId));
  if (!thread) {
    return {
      thread: {
        roomId,
        studentId,
        studentName: member.name,
        messages: [],
        updatedAt: new Date(0).toISOString(),
      } satisfies ClassroomMessageThread,
      unreadCount: 0,
    };
  }
  const updated = await updateThread(roomId, studentId, (current) => {
    if (!current) return { result: null };
    const next = markDirectMessagesRead(current, user.id);
    return next === current ? { result: current } : { result: next, next };
  });
  const latest = updated ?? thread;
  return { thread: latest, unreadCount: unreadDirectMessageCount(latest, user.id) };
}

export async function sendClassroomDirectMessage(
  roomId: string,
  user: Account,
  input: Record<string, unknown>,
) {
  const { room, role } = await getRoomForUser(roomId, user);
  const studentId = role === "student" ? user.id : input.studentId;
  if (typeof studentId !== "string" || !/^[a-f\d-]{36}$/i.test(studentId))
    throw new ApplicationError("Choose a valid classroom student.", 400);
  const member = room.members.find((entry) => entry.id === studentId);
  if (!member) throw new ApplicationError("Messages are limited to approved classroom members.", 403);
  const body = validateDirectMessage(input.body);
  if (await rateLimited(`classroom-message:${roomId}:${user.id}`, 20, 60))
    throw new ApplicationError("You are sending messages too quickly. Please wait a moment.", 429);

  const now = new Date().toISOString();
  const message = {
    id: randomUUID(),
    senderId: user.id,
    senderName: user.name.slice(0, 60),
    body,
    createdAt: now,
    readBy: [user.id],
  };
  const thread = await updateThread(roomId, studentId, (current) => {
    const base: ClassroomMessageThread = current ?? {
      roomId,
      studentId,
      studentName: member.name.slice(0, 60),
      messages: [],
      updatedAt: now,
    };
    return { result: message, next: appendDirectMessage(base, message, now) };
  });
  return { message: thread };
}
