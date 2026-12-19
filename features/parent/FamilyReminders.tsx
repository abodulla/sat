"use client";

import { displayDate, displayDateTime } from "@/lib/client/format";
import type { ConsentLink } from "@/features/connections/types";
import { familyReminders } from "@/lib/domain/family-reminders";

export function FamilyReminders({ learner }: { learner: ConsentLink }) {
  const calendar = learner.permissions?.calendar
    ? learner.progress?.calendar
    : undefined;
  const assignments = learner.permissions?.assignments
    ? learner.assignments
    : undefined;
  if (learner.status !== "approved" || (!calendar && !assignments)) return null;
  const { tasks, deadlines } = familyReminders(
    calendar,
    assignments,
    Date.now(),
  );
  return (
    <section className="card family-insight">
      <h3>Upcoming reminders for {learner.name || learner.email}</h3>
      <p>Today and the next six days in UTC. Only shared items appear here.</p>
      {tasks.length || deadlines.length ? (
        <ul>
          {tasks.map((item) => (
            <li key={item.day}>
              <time dateTime={item.day}>{displayDate(item.day)}</time> · {item.remaining}{" "}
              {item.remaining === 1 ? "study task" : "study tasks"} left
            </li>
          ))}
          {deadlines.map((item) => (
            <li key={item.id}>
              {item.title} due{" "}
              <time dateTime={item.dueAt}>
                {displayDateTime(item.dueAt, { timeZone: "UTC", dateStyle: "medium", timeStyle: "long" })}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p>No upcoming reminders in the shared schedule.</p>
      )}
    </section>
  );
}
