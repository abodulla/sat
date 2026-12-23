"use client";

import { useState } from "react";
import type { Data, StudyTask } from "@/lib/core";
import type { StudyCommitment } from "@/lib/domain/study-commitments";
import {
  duplicateTask,
  insertStudyTask,
  movedTask,
  moveRestriction,
} from "@/lib/domain/study-recovery";
import {
  isDateKey,
  localDateKey,
  setTaskCompletion,
  studyGoal,
  validStudyGoal,
} from "@/lib/domain/study";

export type StudyPanelProps = {
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onFocus: (category: string) => void;
};

export function useStudyCalendar(
  { data, onChange, onToast }: StudyPanelProps,
  commitments: StudyCommitment[],
) {
  const today = localDateKey();
  const [selectedDate, setSelectedDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("General");
  const [minutes, setMinutes] = useState("20");
  const [goal, setGoal] = useState(String(studyGoal(data)));

  function addTask() {
    if (data.tasks.length >= 5000)
      return onToast(
        "Your checklist has reached its 5,000-task limit. Remove an old task first.",
        true,
      );
    const clean = title.trim(),
      duration = Number(minutes);
    if (clean.length < 3 || clean.length > 120)
      return onToast("Use a task title of 3–120 characters.", true);
    if (!isDateKey(selectedDate))
      return onToast("Choose a valid study date.", true);
    if (!Number.isInteger(duration) || duration < 1 || duration > 240)
      return onToast("Choose a task length of 1–240 minutes.", true);
    const task: StudyTask = {
      id: crypto.randomUUID(),
      title: clean,
      category,
      done: false,
      createdAt: new Date().toISOString(),
      scheduledFor: selectedDate,
      estimatedMinutes: duration,
    };
    if (duplicateTask(data.tasks, task))
      return onToast(
        "This task is already on your checklist for this date.",
        true,
      );
    onChange((previous) => insertStudyTask(previous, task));
    setTitle("");
    onToast("Study task scheduled. Account save pending.");
  }

  function saveGoal() {
    const value = Number(goal);
    if (!validStudyGoal(value))
      return onToast("Choose a daily practice goal of 5–240 minutes.", true);
    onChange((previous) => ({ ...previous, studyGoalMinutes: value }));
    onToast("Daily practice goal updated. Account save pending.");
  }

  function toggleTask(id: string, done: boolean) {
    onChange((previous) => ({
      ...previous,
      tasks: previous.tasks.map((task) =>
        task.id === id ? setTaskCompletion(task, done) : task,
      ),
    }));
  }

  function rescheduleTask(id: string, date: string) {
    if (date && !isDateKey(date))
      return onToast("Choose a valid study date.", true);
    const task = data.tasks.find((item) => item.id === id);
    if (!task || task.done || task.scheduledFor === date) return;
    const issue = moveRestriction(task, date, commitments, new Date());
    if (issue) return onToast(issue, true);
    if (
      duplicateTask(
        data.tasks.filter((t) => t.id !== id),
        movedTask(task, date),
      )
    )
      return onToast(
        "This task is already on your checklist for that date.",
        true,
      );
    onChange((previous) => ({
      ...previous,
      tasks: previous.tasks.map((item) =>
        item.id === id && !item.done && item.scheduledFor === task.scheduledFor
          ? movedTask(item, date)
          : item,
      ),
    }));
    onToast("Study task moved. Account save pending.");
  }

  function deleteTask(id: string) {
    onChange((previous) => ({
      ...previous,
      tasks: previous.tasks.filter((task) => task.id !== id),
    }));
    onToast("Study task removed. Account save pending.");
  }

  function goToToday() {
    setSelectedDate(today);
    setMonth(today.slice(0, 7));
  }

  return {
    today,
    selectedDate,
    setSelectedDate,
    month,
    setMonth,
    title,
    setTitle,
    category,
    setCategory,
    minutes,
    setMinutes,
    goal,
    setGoal,
    addTask,
    saveGoal,
    toggleTask,
    rescheduleTask,
    deleteTask,
    goToToday,
  };
}
