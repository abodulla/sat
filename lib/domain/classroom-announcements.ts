/** Teacher-only classroom announcements. Never include student contact details. */
export type ClassroomAnnouncement = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  authorName: string;
  pinned: boolean;
};

export const MAX_CLASSROOM_ANNOUNCEMENTS = 30;
export const MAX_PINNED_ANNOUNCEMENTS = 3;

export function announcementDraft(title: unknown, body: unknown) {
  if (typeof title !== "string" || typeof body !== "string")
    throw new Error("Enter an announcement title and message.");
  const safeTitle = title.trim().replace(/\s+/g, " ");
  const safeBody = body.trim().replace(/\r\n?/g, "\n");
  if (safeTitle.length < 3 || safeTitle.length > 100)
    throw new Error("Announcement titles must be 3–100 characters.");
  if (safeBody.length < 4 || safeBody.length > 1500)
    throw new Error("Announcement messages must be 4–1500 characters.");
  return { title: safeTitle, body: safeBody };
}

export function publishAnnouncement(
  existing: readonly ClassroomAnnouncement[],
  entry: ClassroomAnnouncement,
): ClassroomAnnouncement[] {
  if (existing.some((item) => item.id === entry.id))
    return [...existing];
  if (existing.length >= MAX_CLASSROOM_ANNOUNCEMENTS)
    throw new Error("Classroom has 30 announcements. Remove an old post before adding another.");
  return [entry, ...existing];
}

export function pinAnnouncement(
  existing: readonly ClassroomAnnouncement[],
  id: string,
  pinned: boolean,
): ClassroomAnnouncement[] {
  if (!existing.some((entry) => entry.id === id))
    throw new Error("Announcement not found.");
  if (pinned && !existing.some((entry) => entry.id === id && entry.pinned) &&
      existing.filter((entry) => entry.pinned).length >= MAX_PINNED_ANNOUNCEMENTS)
    throw new Error("Up to three announcements can be pinned.");
  return existing.map((entry) => entry.id === id ? { ...entry, pinned } : entry);
}

export function orderedAnnouncements(
  announcements: readonly ClassroomAnnouncement[],
): ClassroomAnnouncement[] {
  return [...announcements].sort((a, b) =>
    Number(b.pinned) - Number(a.pinned) ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.id.localeCompare(a.id));
}
