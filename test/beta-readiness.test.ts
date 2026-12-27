import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  betaInventory,
  betaContentTargets,
} from "../lib/domain/beta-content.ts";
import { duplicateAudit } from "../lib/domain/duplicate-audit.ts";
import { academicWords } from "../lib/content/academic-words.ts";
import { contextPractice } from "../lib/content/context-practice.ts";
import { workshops } from "../lib/content/workshops.ts";
import { DEMO_SAT_FORM } from "../lib/domain/demo-sat-form.ts";
import { SECTION_PAIRS } from "../lib/domain/section-sets.ts";
import { PRACTICE_FORM_B } from "../lib/domain/practice-form-b.ts";
import { examModules } from "../lib/domain/mock-exams.ts";
import { normalizePublishedSatAttempt } from "../lib/domain/published-sat-forms.ts";
import { summarizeContentGovernance } from "../lib/domain/content-governance.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import {
  changeChat,
  chatView,
  emptyChat,
  retainChat,
} from "../lib/domain/student-chat.ts";
import type { Question } from "../lib/domain/types.ts";
import type { MathInputQuestion } from "../lib/domain/math-response.ts";

const read = <T = Question>(name: string): T[] =>
  JSON.parse(readFileSync("lib/content/" + name + ".json", "utf8"));
const supplemental = read("practice-skills");
const practice = [
  ...read("sat-questions"),
  ...supplemental,
  ...read("math-practice"),
  ...contextPractice,
];
const diagnostic = read("diagnostic-skills"),
  mastery = read("mastery-skills");
const exam = [...read("exam-choices"), ...read("form-b-choices"), ...read("section-choices")];
const numeric = [
  ...read<MathInputQuestion>("section-numeric"),
  ...read<MathInputQuestion>("exam-numeric"),
  ...read<MathInputQuestion>("form-b-numeric"),
];
const forms = [DEMO_SAT_FORM, PRACTICE_FORM_B];
test("inventory excludes archive, checks actual materials and reports shortages", () => {
  const active = [...practice, ...mastery, ...diagnostic, ...exam, ...numeric];
  const summary = summarizeContentGovernance(active);
  assert.equal(summary.status, "healthy", JSON.stringify(summary));
  const shapes = new Set<string>();
  for (const q of active) {
    const skill = SAT_SKILLS.find((s) => s.id === q.skill);
    assert.equal(skill?.domain, q.category, q.id);
    assert.equal(skill?.section, "section" in q ? q.section : "math", q.id);
    assert.match(q.difficulty ?? "", /^(easy|medium|hard)$/i);
    assert.ok(q.explanation.trim().length >= 25, q.id);
    if ("section" in q && q.section === "rw") assert.ok(q.passage.trim(), q.id);
    const shape = (("passage" in q ? q.passage : "") + q.prompt)
      .replace(/\d+/g, "#")
      .toLowerCase();
    assert.ok(!shapes.has(shape), q.id);
    shapes.add(shape);
  }
  assert.deepEqual(
    betaContentTargets(practice, diagnostic, mastery, exam, numeric).filter(
      (t) => !t.met,
    ),
    [],
  );
  const videos = new Set(workshops.map((w) => w.skill));
  for (const { skill, cards } of workshops) {
    const clip = readFileSync("lib/content/lessons/" + skill + ".webm");
    assert.equal(clip.readUInt32BE(0), 0x1a45dfa3);
    assert.equal(cards.length, 6);
    assert.ok(cards.every(([heading, text]) => heading && text.length > 30));
  }
  const report = betaInventory(
    practice,
    diagnostic,
    exam,
    numeric,
    forms,
    videos, SECTION_PAIRS,
  );
  assert.equal(practice.filter(q=>q.section==="math").length,250);
  assert.equal(betaInventory(practice, diagnostic, exam, numeric, forms, videos, forms)[3].actual,0);
  assert.deepEqual(
    report.map((m) => m.actual),
    [637, 2, 1, 4, 352, 37, 10, 352, 5, 10],
  );
  assert.deepEqual(
    report.map((m) => m.target),
    [500, 2, 1, 4, 300, 30, 10, 200, 5, 10],
  );
  const short = betaInventory(
    [...practice.slice(0, 499), practice[0]],
    [],
    exam,
    [],
    forms,
    new Set(),
  );
  for (const i of [0, 1, 2, 3, 6]) assert.equal(short[i].met, false);
  assert.equal(
    normalizePublishedSatAttempt({
      form: forms[1],
      section: "rw",
      moduleIndex: 1,
    }),
    null,
  );
  assert.equal(
    normalizePublishedSatAttempt({ form: forms[1], section: "other" }),
    null,
  );
  for (const section of ["rw", "math"] as const) {
    const modules = examModules("sat-practice", undefined, section);
    assert.equal(modules.length, 2);
    assert.ok(modules.every((m) => m.section === section));
  }
});

test("current pools include numeric drills and have no normalized overlap", () => {
  const pools = {
    practice: [...practice, ...read<MathInputQuestion>("sat-numeric")],
    diagnostic,
    mastery,
    protected: [...exam, ...numeric],
  };
  const items = Object.values(pools).flat();
  assert.equal(new Set(items.map(q => q.id)).size, items.length);
  assert.deepEqual(duplicateAudit(pools), {
    exact: 0, numericVariants: 0, reusedDiagrams: 0, protectedOverlap: 0,
  });
});

test("incomplete numeric keys and untraceable choices cannot count toward beta", () => {
  const incomplete = numeric.map(q =>
    forms[0].questionSets.flat().includes(q.id) ? { ...q, explanation: " " } : q,
  );
  const report = betaInventory(
    [{ ...practice[0], source: "" }, { ...practice[1], options: ["A","B","C"," "] }],
    diagnostic, exam, incomplete, forms, new Set(), SECTION_PAIRS,
  );
  assert.equal(report[0].actual, 0);
  assert.equal(report[1].actual, 1);
  assert.equal(report[3].actual, 4);
});

test("each fixed module spans all four domains and three difficulty levels", () => {
  const items = new Map([...exam, ...numeric].map(q => [q.id, q]));
  for (const form of [...forms,...SECTION_PAIRS]) {
    for (const [index, ids] of form.questionSets.entries()) {
      const rows = ids.map(id => items.get(id)!);
      assert.equal(new Set(rows.map(q => q.category)).size, 4, form.id);
      assert.deepEqual(new Set(rows.map(q => q.difficulty?.toLowerCase())),
        new Set(["easy", "medium", "hard"]), form.id);
      assert.equal(rows.filter(q => "answer" in q).length, index < 2 ? 0 : 6);
    }
  }
});

test("each context question uses its own passage, distinct distractors and the intended meaning", () => {
  for (const [i, q] of contextPractice.entries()) {
    const [term, meaning, example] = academicWords[i];
    assert.ok(example.toLowerCase().includes(term), term);
    assert.equal(q.passage, example);
    assert.equal(q.options[q.correct], meaning);
    assert.ok(q.explanation.includes(meaning));
    assert.ok(q.explanation.split(" Here, ")[0].length > 16, term);
    assert.doesNotMatch(q.explanation, /undefined/);
  }
});

test("solve transfer and Form B math independently of option order", () => {
  const solve = (bank: Question[], solutions: (string | number)[]) => {
    const rows = bank.filter((q) => q.section === "math");
    assert.deepEqual(
      rows.map((q) => q.options[q.correct]),
      solutions.map((x) => String(x).replace(/^-/, "−")),
    );
  };
  const transfer = (bank: Question[]) =>
    bank.filter((q) => q.source === "sat-studio-transfer");
  solve(transfer(supplemental), [
    (12 + 15) / 3,
    -15 / 3,
    -6 / 4,
    -3 / 2,
    6 + 12 / 3,
    5 * 2 + 4,
    9 / 3,
    9 - 4,
    Math.floor((40 / 1.2 - 6) / 2.5),
    11 - 3,
    -2 * 2 * 3,
    (320 * 3) / 8,
    2 / (1 / 12 + 1 / 20),
    (100 * 12) / 80,
    13200 / 88,
    16,
    17 - 2,
    (12 * 5280) / 60,
    "Negative",
    "7/40",
    "1/2",
    51,
    "20 ± 1",
    "That clinic treats milder cases",
    "Mix thoroughly and draw blindly",
    96 / 3,
    1,
    (180 * 4) / 9,
    3 * 29 - 6,
    "24/25",
    Math.hypot(6, 8),
    4 ** 2,
    18 / 2,
  ]);
  solve(transfer(diagnostic), [
    15 + 4,
    31 + 8 * 6,
    -8,
    (11 - 3) / 2,
    7 - 4 + 1,
    3,
    Math.sqrt(64),
    0,
    2.5 * 60,
    (9 * 7) / 2,
    7,
    Math.round(92 / 1.15),
    (10 * 7) / 2,
    (150 / 6) ** 1.5,
    52,
    (8 * 15) / 6,
  ]);
  solve(transfer(mastery), [
    7 * 8,
    2 * (20 - 6),
    24 / 3,
    9 - 6,
    3,
    18 / 2,
    24 / 4,
    3 * 6,
    32 / 8,
    10 / 2,
    "2/3",
    5 * 5 - 6,
    4,
    1,
    Math.ceil(157 / 12),
    1 - 6,
    20 / 4,
    3 * 2,
    9,
    3,
    Math.sqrt(16) * 2,
    4 * 5,
    7,
    2 * 3 * -3,
    56 / 8,
    (60 * 3) / 8,
    3 * 7,
    84 / 4,
    18 / 0.12,
    2 * 17,
    5,
    9 / 3,
    0,
    25 + 2 * 3,
    -5 * 2,
    -4,
    0.9 ** 2,
    "8/15",
    1 - 0.38,
    32,
    (6 / 2) ** 2,
    "0.30",
    "Students who walk",
    "Support for generalizing to residents",
    "To account for expectations",
    9 ** 2,
    (4 * 27) / 3,
    2 * 5 * 3,
    180 / 3,
    108 / 3,
    90 - 37,
    10 ** 2 / 2,
    (36 * 5) / 12,
    2 * 6,
    -7,
    Math.hypot(6, 8),
    80 / 5,
  ]);
  solve(read("form-b-choices"), [
    7 + 15,
    (58 / 2 - 7) / 2,
    -12 / 3,
    "7d + 11",
    5 - 12 / 3,
    7 * 3,
    9 * 2,
    Math.floor(560 / 32),
    5,
    "x⁷",
    "3x + 2",
    (10 - 8) / 2,
    0,
    48,
    (0.86 ** 2).toFixed(4),
    2 ** 3,
    "33%",
    "An association among city residents",
  ]);
  assert.deepEqual(
    read<MathInputQuestion>("form-b-numeric").map((q) => q.answer),
    [7 / 0.04, 6 + 12 / 4, 6 * 2, 3 ** 2 - 6],
  );
});

test("moderation assignment is exclusive, expires, and allows emergency handover", () => {
  const at = "2026-11-01T03:00:00Z",
    now = Date.parse(at);
  const a = { id: "a", role: "admin" },
    b = { id: "b", role: "admin" };
  const student = { id: "pupil", emailVerifiedAt: at, role: "student" };
  const state = changeChat(emptyChat(), a, { action: "resume" }, "open", at);
  changeChat(
    state,
    student,
    { action: "send", text: "Help with slopes" },
    "p",
    at,
  );
  assert.throws(() =>
    changeChat(state, b, { action: "approve", postId: "p" }, "v", at),
  );
  assert.throws(() => changeChat(state, b, { action: "resume" }, "o", at));
  const handed = changeChat(
    changeChat(state, b, { action: "pause" }, "c", at),
    b,
    { action: "resume" },
    "o",
    at,
  );
  changeChat(handed, b, { action: "approve", postId: "p" }, "v", at);
  assert.equal(chatView(handed, student).posts.length, 1);
  retainChat(handed, now + 3600000, 7);
  assert.equal(chatView(handed, student).posts.length, 0);
  assert.throws(() =>
    changeChat(
      handed,
      student,
      { action: "send", text: "late" },
      "q",
      new Date(now + 3600000).toISOString(),
    ),
  );
  retainChat(handed, now + 91 * 86400000, 7);
  assert.deepEqual(handed.audit, []);
});

test("a suspended learner can appeal after message expiry without republishing expired text", () => {
  const at = "2026-11-01T00:00:00Z";
  const admin = {id:"assigned", role:"admin"};
  const learner = {id:"learner", role:"student", emailVerifiedAt:at};
  const state = changeChat(emptyChat(),admin,{action:"resume"},"start",at);
  changeChat(state,learner,{action:"send",text:"Please explain this proof"},"old",at);
  changeChat(state,admin,{action:"suspend",postId:"old"},"suspension",at);
  const later = "2026-11-04T00:00:00Z";
  retainChat(state,Date.parse(later),1);
  assert.equal(JSON.stringify(state).includes("explain this proof"),false);
  assert.equal(chatView(state,learner).cases[0].id,"old");
  changeChat(state,learner,{action:"appeal",postId:"old"},"case",later);
  const renewed = changeChat(state,admin,{action:"resume"},"new",later);
  changeChat(renewed,admin,{action:"grant",postId:"old"},"decision",later);
  assert.equal(chatView(renewed,learner).suspended,false);
  assert.deepEqual(chatView(renewed,admin).posts,[]);
});

test("practice answer order cannot predict a run of protected section answers", () => {
  const sequence = (file:string) => read(file).map(q=>q.correct).join("");
  const section = sequence("section-choices");
  const publicItems = sequence("math-practice");
  assert.equal(section.length,172);
  assert.equal(publicItems.length,136);
  // Twelve consecutive identical positions are unlikely under independent
  // four-way shuffles. Check shifted blocks as well as matching prefixes.
  for(let i=0;i+12<=publicItems.length;i++){
    assert.ok(!section.includes(publicItems.slice(i,i+12)), "Repeated answer positions starting at practice item "+(i+1));
  }
});
