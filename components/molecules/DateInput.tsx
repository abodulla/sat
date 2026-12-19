"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { calendarDays, localDateKey, shiftMonth } from "@/lib/domain/study";
import {
  dateInputText,
  parseDateInput,
  twoDigits,
} from "@/lib/client/date-input";
import { displayDate } from "@/lib/client/format";
import styles from "./DateInput.module.css";

type Props = {
  id?: string;
  "aria-label"?: string;
  name?: string;
  value?: string;
  onChange?: (value: string) => void;
  onInvalidChange?: (invalid: boolean) => void;
  withTime?: boolean;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
};

const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("en-US", { month: "long" }),
);

// A browser's native date picker can ignore the document's language and calendar.
export function DateInput({
  value,
  onChange,
  name,
  onInvalidChange,
  withTime = false,
  min,
  max,
  placeholder,
  ...props
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState("");
  const current = value ?? saved;
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [touched, setTouched] = useState(false);
  const format = withTime ? "MM/DD/YYYY h:mm AM/PM" : "MM/DD/YYYY";
  const parsed = editing === null ? current : parseDateInput(editing, withTime);
  const error =
    parsed === null
      ? "Enter a valid date using " + format + "."
      : !parsed
        ? props.required
          ? "Choose a date."
          : ""
        : min && parsed < min
          ? "Choose " + dateInputText(min) + " or later."
          : max && parsed > max
            ? "Choose " + dateInputText(max) + " or earlier."
            : "";

  useEffect(() => {
    input.current?.setCustomValidity(error);
    onInvalidChange?.(!!error);
  }, [error, onInvalidChange]);
  useEffect(() => {
    setEditing(null);
  }, [current]);

  function commit(next: string) {
    setEditing(null);
    setTouched(false);
    if (value === undefined) setSaved(next);
    if (current !== next) onChange?.(next);
  }

  return (
    <>
      <span className={styles.field}>
        <input
          {...props}
          ref={input}
          type="text"
          lang="en-US"
          dir="ltr"
          autoComplete="off"
          placeholder={placeholder ?? format}
          value={editing ?? dateInputText(current)}
          aria-invalid={touched && !!error}
          onInvalid={() => setTouched(true)}
          onBlur={() => setTouched(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setEditing(null);
            if (event.key === "ArrowDown" && event.altKey) {
              event.preventDefault();
              setOpen(true);
            }
          }}
          onChange={(event) => {
            const text = event.target.value;
            const next = parseDateInput(text, withTime);
            if (
              next === null ||
              (next && ((min && next < min) || (max && next > max)))
            ) {
              setEditing(text);
              setTouched(false);
            } else commit(next);
          }}
        />
        <button
          type="button"
          className={styles.trigger}
          disabled={props.disabled}
          aria-label="Open calendar"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <CalendarDays size={16} aria-hidden />
        </button>
      </span>
      {name && (
        <input
          type="hidden"
          name={name}
          value={current}
          disabled={props.disabled}
        />
      )}
      {touched && error && (
        <small role="alert" className={styles.error}>
          {error}
        </small>
      )}
      {open &&
        input.current &&
        createPortal(
          <Calendar
            value={current}
            min={min}
            max={max}
            withTime={withTime}
            close={() => setOpen(false)}
            choose={commit}
          />,
          input.current.closest(".role-layout, .platinum-auth") ??
            document.body,
        )}
    </>
  );
}

function Calendar({
  value,
  min = "1900-01-01",
  max = "2200-12-31",
  withTime,
  close,
  choose,
}: Pick<Props, "min" | "max" | "withTime"> & {
  value: string;
  close: () => void;
  choose: (value: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const initial = value || localDateKey();
  const [day, setDay] = useState(
    (initial < min ? min : initial > max ? max : initial).slice(0, 10),
  );
  const [month, setMonth] = useState(day.slice(0, 7));
  const [hour, setHour] = useState(Number((value || min).slice(11, 13) || 12));
  const [minute, setMinute] = useState((value || min).slice(14, 16) || "00");
  const selected = day + (withTime ? `T${twoDigits(hour)}:${minute}` : "");
  const year = Number(month.slice(0, 4));
  const firstYear = Number(min.slice(0, 4));
  const lastYear = Number(max.slice(0, 4));
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function finish(next: string) {
    dialog.current?.close();
    choose(next);
  }

  return (
    <dialog
      className={styles.calendar}
      aria-label="Choose a date"
      ref={dialog}
      onClose={close}
    >
      <div className={styles.row}>
        <button
          type="button"
          aria-label="Previous month"
          disabled={month <= min.slice(0, 7)}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label="Month"
          value={month.slice(5)}
          onChange={(e) => setMonth(year + "-" + e.target.value)}
        >
          {months.map((label, i) => (
            <option key={label} value={twoDigits(i + 1)}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Year"
          value={year}
          onChange={(e) => setMonth(e.target.value + month.slice(4))}
        >
          {Array.from({ length: lastYear - firstYear + 1 }, (_, i) => (
            <option key={i}>{firstYear + i}</option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Next month"
          disabled={month >= max.slice(0, 7)}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className={styles.days}>
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((label) => (
          <small key={label}>{label}</small>
        ))}
        {calendarDays(month).map((key, index) =>
          key ? (
            <button
              key={key}
              type="button"
              aria-label={displayDate(key)}
              aria-pressed={day === key}
              disabled={key < min.slice(0, 10) || key > max.slice(0, 10)}
              onClick={() => (withTime ? setDay(key) : finish(key))}
            >
              {Number(key.slice(8))}
            </button>
          ) : (
            <span key={index} />
          ),
        )}
      </div>
      {withTime && (
        <>
          <div className={styles.row}>
            <select
              aria-label="Hour"
              value={hour % 12 || 12}
              onChange={(e) =>
                setHour((+e.target.value % 12) + (hour >= 12 ? 12 : 0))
              }
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
            <select
              aria-label="Minute"
              value={minute}
              onChange={(e) => setMinute(e.target.value)}
            >
              {Array.from({ length: 60 }, (_, i) => (
                <option key={i}>{twoDigits(i)}</option>
              ))}
            </select>
            <select
              aria-label="AM or PM"
              value={hour >= 12 ? "PM" : "AM"}
              onChange={(e) =>
                setHour((hour % 12) + (e.target.value === "PM" ? 12 : 0))
              }
            >
              <option>AM</option>
              <option>PM</option>
            </select>
          </div>
          <p aria-live="polite">{dateInputText(selected)}</p>
        </>
      )}
      <div className={styles.row}>
        <button type="button" onClick={() => finish("")}>
          Clear
        </button>
        <button type="button" onClick={() => dialog.current?.close()}>
          Cancel
        </button>
        {withTime && (
          <button
            type="button"
            disabled={
              selected < min || selected > max || day.slice(0, 7) !== month
            }
            onClick={() => finish(selected)}
          >
            Apply
          </button>
        )}
      </div>
    </dialog>
  );
}
