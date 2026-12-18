"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  return (
    <div className="role-operation-page">
      <header className="role-operation-header">
        <div>
          <span className="role-operation-eyebrow">{ui("Instructor workspace")}</span>
          <h2>{ui("Question Bank Builder")}</h2>
          <p>
            {ui("Write SAT questions, save drafts, and choose published questions for an assignment.")}
          </p>
        </div>
      </header>
      {selection.bankQuestionIds.length > 0 && (
        <div className="bank-selection-bar">
          <strong>{selection.bankQuestionIds.length} {ui("selected")}</strong>
          <button className="btn primary" type="button" onClick={onAssign}>
            {ui("Choose a classroom")} <ArrowRight size={16} />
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
