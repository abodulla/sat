"use client";
import { suggestions } from "@/lib/domain/course-feedback";
import { useScopedResource } from "../connections/useScopedResource";
import { Form, Pick } from "../classrooms/LessonDesk";

export function CourseFeedback({
  account,
  classroomId,
}: {
  account: string;
  classroomId: string;
}) {
  const { value, error, busy, update } = useScopedResource<{
    forms: { id: string; from: string; to: string; submitted: boolean }[];
  }>(account, "/api/center/academic?classroomId=" + classroomId);
  const ratings = ["1", "2", "3", "4", "5"].map((id) => ({ id, name: id }));
  if (error)
    return (
      <p role="status">
        Course feedback unavailable.{" "}
        <button type="button" className="btn ghost" onClick={() => update()}>
          Check again
        </button>
      </p>
    );
  if (!value?.forms.length) return null;
  return (
    <section
      className="card lesson-desk"
      aria-label="Anonymous course feedback"
    >
      <h3>Anonymous course feedback</h3>
      {value.forms.map((s) => (
        <fieldset key={s.id} disabled={busy}>
          <legend>
            {s.from} – {s.to}
          </legend>
          {s.submitted ? (
            <p role="status">Thanks. Your feedback is recorded.</p>
          ) : (
            <>
              <p>
                Rate each area from 1 (poor) to 5 (excellent). Only group
                averages are shared after closing, with at least three
                responses. Suggestions need three votes. Your enrollment is
                checked separately to prevent a second response.
              </p>
              <Form
                action="respond"
                confirm="Submit once? Anonymous ratings cannot be edited."
                label="Submit feedback"
                values={{ classroomId, survey: s.id }}
                run={(data) => void update(data)}
              >
                <Pick name="clarity" label="Lesson clarity" items={ratings} />
                <Pick name="pacing" label="Pace of lessons" items={ratings} />
                <Pick
                  optional
                  name="suggestion"
                  label="What would help next time?"
                  items={suggestions.map((id) => ({ id, name: id }))}
                />
              </Form>
            </>
          )}
        </fieldset>
      ))}
    </section>
  );
}
