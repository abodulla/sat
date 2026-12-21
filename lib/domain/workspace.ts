import { type Data } from "./types.ts";
export const emptyData = (): Data => ({
  name: "Student",
  target: 1500,
  tests: [],
  practices: [],
  tasks: [],
});
