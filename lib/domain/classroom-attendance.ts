/** Privacy-scoped attendance for approved classroom members.
 * A missing mark is "not recorded", never implicitly absent. */
export type AttendanceStatus = "present" | "late" | "absent" | "excused";
export type AttendanceMark = {
  studentId: string;
  date: string; // Teacher-entered class calendar day YYYY-MM-DD
  status: AttendanceStatus;
  note: string;
  updatedAt: string;
};
export type AttendanceInput = {
  studentId: string; date: string; status: AttendanceStatus | "clear"; note: string;
};
export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = ["present","late","absent","excused"];
export const MAX_ATTENDANCE_MARKS = 4000;

function validCalendarDay(date: string): boolean {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return false;
  const parsed=new Date(date+"T12:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===date;
}
/** Validate fully before write, including date bounds (no stale/future bulk edits). */
export function validateAttendanceInput(
  input: Record<string,unknown>,
  now = new Date(),
): AttendanceInput {
  const studentId=input.studentId, date=input.date, status=input.status;
  if(typeof studentId!=="string" || !/^[a-f\d-]{36}$/i.test(studentId))
    throw new Error("Choose a valid approved student.");
  if(typeof date!=="string" || !validCalendarDay(date))
    throw new Error("Choose a valid class date.");
  const dateMs=Date.parse(date+"T12:00:00.000Z");
  const current=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),12);
  if(dateMs < current-730*86400000 || dateMs > current+90*86400000)
    throw new Error("Attendance dates must be within two years past or 90 days ahead.");
  if(typeof status!=="string" || (status!=="clear" && !ATTENDANCE_STATUSES.includes(status as AttendanceStatus)))
    throw new Error("Choose a valid attendance status.");
  const note=typeof input.note==="string"?input.note.trim():"";
  if(note.length>200)throw new Error("Attendance notes must be 200 characters or fewer.");
  if(status==="clear" && note) throw new Error("Clear the note when removing an attendance mark.");
  return {studentId,date,status:status as AttendanceInput["status"],note};
}

/** Replace only the targeted student/day pair and keep all other changes intact. */
export function upsertAttendance(
  previous: readonly AttendanceMark[],
  entry: AttendanceMark | {studentId:string;date:string;status:"clear"},
): AttendanceMark[] {
  const other=previous.filter(x=>x.studentId!==entry.studentId || x.date!==entry.date);
  if(entry.status==="clear")return other;
  if(other.length>=MAX_ATTENDANCE_MARKS)throw new Error("Attendance storage is full for this classroom.");
  return [...other,entry].sort((a,b)=>b.date.localeCompare(a.date) || a.studentId.localeCompare(b.studentId));
}
export function attendanceSummary(marks: readonly AttendanceMark[], studentId:string) {
  const mine=marks.filter(mark=>mark.studentId===studentId);
  return {
    recorded:mine.length,
    present:mine.filter(mark=>mark.status==="present").length,
    late:mine.filter(mark=>mark.status==="late").length,
    absent:mine.filter(mark=>mark.status==="absent").length,
    excused:mine.filter(mark=>mark.status==="excused").length,
  };
}
