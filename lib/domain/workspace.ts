import { RW_CATEGORIES, type Data } from "./types.ts";
export const emptyData = (): Data => ({
  name: "Student",
  target: 1500,
  tests: [],
  practices: [],
  tasks: [],
});
export function demoData(today = new Date()): Data {
  const seed: [
    [number, number, number, number[]],
    [number, number, number, number[]],
    [number, number, number, number[]],
    [number, number, number, number[]],
  ] = [
    [24, 470, 520, [6, 3, 4, 2]],
    [17, 510, 560, [5, 3, 3, 2]],
    [10, 540, 600, [4, 2, 3, 1]],
    [3, 580, 640, [3, 2, 2, 1]],
  ];
  return {
    name: "Demo Explorer",
    target: 1500,
    tests: seed.map(([days, rw, math, mistakes], i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - days);
      return {
        id: `sample-${i}`,
        date: d.toISOString().slice(0, 10),
        rw,
        math,
        mistakes: Object.fromEntries(
          RW_CATEGORIES.map((c, j) => [c, mistakes[j]]),
        ),
        source: "Bluebook practice",
        notes: "Sample scores for demonstration",
      };
    }),
    practices: [],
    tasks: [
      {
        id: "demo-task-1",
        title: "Practice Craft & Structure for 20 minutes",
        category: "Craft & Structure",
        done: false,
        createdAt: today.toISOString(),
      },
      {
        id: "demo-task-2",
        title: "Review comma and semicolon rules",
        category: "Standard English Conventions",
        done: false,
        createdAt: today.toISOString(),
      },
      {
        id: "demo-task-3",
        title: "Complete a timed Math practice set",
        category: "Math",
        done: true,
        createdAt: today.toISOString(),
      },
    ],
  };
}
