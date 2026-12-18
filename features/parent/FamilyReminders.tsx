"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import type { ConsentLink } from "@/features/connections/types";
import { familyReminders } from "@/lib/domain/family-reminders";

export function FamilyReminders({ learner }: { learner: ConsentLink }) {
  const { t: ui } = useInterfaceLanguage();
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
      <h3>{ui("Upcoming reminders for")} {learner.name || learner.email}</h3>
      <p>{ui("Today and the next six days in UTC. Only shared items appear here.")}</p>
      {tasks.length || deadlines.length ? (
        <ul>
          {tasks.map((item) => (
            <li key={item.day}>
              <time dateTime={item.day}>{item.day}</time> · {item.remaining}{" "}
              {item.remaining === 1 ? ui("study task") : ui("study tasks")} {ui("left")}
            </li>
          ))}
          {deadlines.map((item) => (
            <li key={item.id}>
              {item.title} {ui("due")}{" "}
              <time dateTime={item.dueAt}>
                {new Date(item.dueAt).toUTCString()}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p>{ui("No upcoming reminders in the shared schedule.")}</p>
      )}
    </section>
  );
}
