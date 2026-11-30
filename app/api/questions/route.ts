import { NextRequest } from "next/server";
import { selectQuestions } from "@/lib/questions";
import { RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/core";
import { fail, json } from "@/lib/http";
export function GET(req: NextRequest) {
  const section = req.nextUrl.searchParams.get("section") || "rw";
  const category = req.nextUrl.searchParams.get("category") || "all";
  const count = Number(req.nextUrl.searchParams.get("count") || 8);
  const difficulty = req.nextUrl.searchParams.get("difficulty") || "all";
  const excluded = req.nextUrl.searchParams.get("exclude") || "";
  const freshOnly = req.nextUrl.searchParams.get("freshOnly") || "0";
  if (!["0", "1"].includes(freshOnly)) return fail("Invalid practice mode.");
  if (excluded.length > 6000 || (excluded && excluded.split(",").length > 300))
    return fail("Too many excluded questions.");
  if (!["rw", "math", "all"].includes(section)) return fail("Invalid section.");
  if (
    category !== "all" &&
    ![...RW_CATEGORIES, ...MATH_CATEGORIES].includes(category as never)
  )
    return fail("Invalid category.");
  if (!Number.isInteger(count) || count < 1 || count > 27)
    return fail("Choose 1–27 questions.");
  if (!["all", "easy", "medium", "hard"].includes(difficulty))
    return fail("Invalid difficulty.");
  return json({
    questions: selectQuestions(section, category, count, difficulty,
      new Set(excluded.split(",").filter(Boolean)), freshOnly === "1"),
  });
}
