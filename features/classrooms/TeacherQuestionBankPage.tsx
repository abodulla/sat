"use client";
import { ArrowRight } from "lucide-react";
import { TeacherQuestionBank } from "./TeacherQuestionBank";
import {
  toggleBankSelection,
  type BankSelection,
} from "./useClassroomsController";

export function TeacherQuestionBankPage({
  onToast,
  onAssign,
  ...selection
}: BankSelection & {
  onToast: (message: string, error?: boolean) => void;
  onAssign: () => void;
}) {
  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">Instructor workspace</span>
          <h2>Question Bank Builder</h2>
          <p>
            Write SAT questions, save drafts, and choose published questions for
            an assignment.
          </p>
        </div>
      </header>
      {selection.bankQuestionIds.length > 0 && (
        <div className="bank-selection-bar">
          <strong>{selection.bankQuestionIds.length} selected</strong>
          <button className="btn primary" type="button" onClick={onAssign}>
            Choose a classroom <ArrowRight size={16} />
          </button>
        </div>
      )}
      <TeacherQuestionBank
        selectedIds={selection.bankQuestionIds}
        onToggle={(id) => toggleBankSelection(selection, id)}
        onToast={onToast}
      />
    </div>
  );
}
