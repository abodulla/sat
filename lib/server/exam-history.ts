import "server-only";
import { storage } from "./storage";
import { ExamHistoryStore } from "./exam-history-store";

export const examHistory = new ExamHistoryStore(storage);
