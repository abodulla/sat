import { activityLabel, type CourseTemplate } from "@/lib/domain/courses";
import styles from "./CourseStudio.module.css";

export function CoursePreview({ template }: { template: CourseTemplate }) {
  return (
    <section className={styles.preview} aria-label="Sequence preview">
      <strong>{template.title || "Untitled course"}</strong>
      {template.description && <p>{template.description}</p>}
      <ol>
        {template.activities.map((a) => (
          <li key={a.id}>
            {activityLabel(a)}
            {a.count > 0 && (
              <>
                {" "}
                · {a.count} {a.count === 1 ? "question" : "questions"}
              </>
            )}
            {a.prerequisites.length > 0 && (
              <small>
                Requires{" "}
                {a.prerequisites
                  .map(
                    (p) =>
                      "step " +
                      (template.activities.findIndex((x) => x.id === p) + 1),
                  )
                  .join(", ")}
              </small>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
