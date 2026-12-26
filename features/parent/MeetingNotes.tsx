"use client";
import { DateInput } from "@/components/molecules/DateInput";
import { displayDate } from "@/lib/client/format";
import type { MeetingView } from "@/lib/domain/family-meetings";
export function MeetingNotes({
  slot,
  family,
  busy,
  save,
}: {
  slot: MeetingView;
  family: boolean;
  busy: boolean;
  save: (data: object) => void;
}) {
  const side = family ? "family" : "instructor";
  const who = (role: string) =>
    role === "instructor" ? "Instructor" : slot.office ? "Student" : "Guardian";
  return (
    <details>
      <summary>Shared agenda and follow-up</summary>
      <p>
        Visible to both participants for 30 days after the meeting. Keep private
        notes separate.
      </p>
      {slot.agenda?.map((item, i) => (
        <p key={i}>
          <bdi>{item}</bdi>
        </p>
      ))}
      {slot.start > Date.now() && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save({
              action: "agenda",
              text: new FormData(e.currentTarget).get("text"),
            });
          }}
        >
          <label className="field">
            Agenda item
            <input name="text" maxLength={200} required />
          </label>
          <button className="btn secondary small" disabled={busy}>
            Share agenda item
          </button>
        </form>
      )}
      {slot.actions?.map((item) => (
        <p key={item.id}>
          <bdi>{item.text}</bdi> · {who(item.owner)} by {displayDate(item.due)}{" "}
          · {item.state}
          {item.state === "proposed" && side !== item.proposer && (
            <button
              className="btn secondary small"
              disabled={busy}
              onClick={() => save({ action: "accept", item: item.id })}
            >
              Accept action
            </button>
          )}
          {item.state === "accepted" && side === item.owner && (
            <button
              className="btn secondary small"
              disabled={busy}
              onClick={() => save({ action: "complete", item: item.id })}
            >
              Mark complete
            </button>
          )}
        </p>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          save({
            action: "propose",
            text: data.get("text"),
            owner: data.get("owner"),
            due: data.get("due"),
          });
        }}
      >
        <label className="field">
          Next action
          <input name="text" maxLength={200} required />
        </label>
        <label className="field">
          Responsible person
          <select name="owner">
            <option value="instructor">Instructor</option>
            <option value="family">{who("family")}</option>
          </select>
        </label>
        <label className="field">
          Due by
          <DateInput name="due" required />
        </label>
        <button className="btn secondary small" disabled={busy}>
          Propose action
        </button>
      </form>
    </details>
  );
}
