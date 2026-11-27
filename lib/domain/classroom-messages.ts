export const MAX_CLASSROOM_MESSAGE_LENGTH = 2000;
export const MAX_CLASSROOM_THREAD_MESSAGES = 200;

export interface ClassroomDirectMessage {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  readBy: string[];
}

export interface ClassroomMessageThread {
  roomId: string;
  studentId: string;
  studentName: string;
  messages: ClassroomDirectMessage[];
  updatedAt: string;
}

export function validateDirectMessage(value: unknown): string {
  if (typeof value !== "string") throw new Error("Enter a message.");
  const body = value.replace(/\r\n?/g, "\n").trim();
  if (!body) throw new Error("Messages cannot be empty.");
  if (body.length > MAX_CLASSROOM_MESSAGE_LENGTH)
    throw new Error(`Messages must be ${MAX_CLASSROOM_MESSAGE_LENGTH} characters or fewer.`);
  return body;
}

export function unreadDirectMessageCount(
  thread: ClassroomMessageThread,
  viewerId: string,
): number {
  return thread.messages.filter(
    (message) => message.senderId !== viewerId && !message.readBy.includes(viewerId),
  ).length;
}

export function markDirectMessagesRead(
  thread: ClassroomMessageThread,
  viewerId: string,
): ClassroomMessageThread {
  let changed = false;
  const messages = thread.messages.map((message) => {
    if (message.senderId === viewerId || message.readBy.includes(viewerId)) return message;
    changed = true;
    return { ...message, readBy: [...message.readBy, viewerId] };
  });
  return changed ? { ...thread, messages } : thread;
}

export function appendDirectMessage(
  thread: ClassroomMessageThread,
  message: ClassroomDirectMessage,
  updatedAt: string,
): ClassroomMessageThread {
  return {
    ...thread,
    messages: [...thread.messages, message].slice(-MAX_CLASSROOM_THREAD_MESSAGES),
    updatedAt,
  };
}
