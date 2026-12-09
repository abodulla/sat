import "server-only";
import { storage } from "./storage";
import { examHistory } from "./exam-history";
import { ExamCompletionStore } from "./exam-completion-store";

export const examCompletions = new ExamCompletionStore(storage, examHistory);
