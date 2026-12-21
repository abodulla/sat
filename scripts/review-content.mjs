/** Build the public-safe register or prepare an offline packet for the content owner.
 * Never write questions, keys, reviewer notes or assessment text into the register. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { contextPractice } from "../lib/content/context-practice.ts";
import { academicWords } from "../lib/content/academic-words.ts";
import { workshops, guides } from "../lib/content/workshops.ts";
import { phase3Lessons } from "../lib/content/sat-lessons.ts";
import { CONCEPT_LESSONS, conceptLessonSkill } from "../lib/domain/concepts.ts";
import { satExamMathInputQuestions } from "../lib/domain/math-response.ts";
import { DEMO_SAT_FORM } from "../lib/domain/demo-sat-form.ts";
import { SECTION_PAIRS } from "../lib/domain/section-sets.ts";
import { PRACTICE_FORM_B } from "../lib/domain/practice-form-b.ts";
import { addStarterVocabulary } from "../lib/domain/vocabulary.ts";
import {
  DIAGNOSTIC_DIFFICULTIES,
  DIAGNOSTIC_SECTIONS,
  DIAGNOSTIC_QUESTION_COUNT,
} from "../lib/domain/diagnostic.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import { summarizeContentGovernance } from "../lib/domain/content-governance.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (name) => readFileSync(join(root, name));
const digest = (content) => createHash("sha256").update(content).digest("hex");
const catalog = new Map();
const sources = new Map();
const active = [],
  practice = [];
const edition = {
  core: "9bb0592",
  course: "7b0499c",
  starter: "cee48b4",
  skills: "c1133f8",
  exams: "7820002",
  expansion: "49a1829",
  formA: "feacfe1",
  diagnostic: "7e429eb",
};
function register(
  id,
  group,
  state,
  paths,
  ref,
  rights,
  material,
  skill = "",
  difficulty = "",
) {
  assert(!catalog.has(id), "Duplicate review identifier " + id);
  for (const file of paths)
    if (!sources.has(file)) sources.set(file, digest(read(file)));
  const sha256 = digest(
    JSON.stringify({ id, group, state, paths, rights, material }),
  );
  catalog.set(id, {
    id,
    group,
    state,
    paths,
    ref,
    rights,
    skill,
    difficulty,
    sha256,
    material,
  });
}
function questions(group, state, filename, baseline, rows) {
  const path = "lib/" + filename;
  for (const q of rows ?? JSON.parse(read(path))) {
    const ref = typeof baseline === "function" ? baseline(q) : baseline;
    const files = path.endsWith("context-practice.ts")
      ? [path, "lib/content/academic-words.ts"]
      : [path];
    register(
      q.id,
      group,
      state,
      files,
      ref,
      q.rights === "original"
        ? "Original declared"
        : q.rights === "authorized"
          ? "Authorization declared"
          : "No declaration",
      q,
      q.skill,
      q.difficulty,
    );
    if (state === "Active") active.push(q);
    if (group === "Practice") practice.push(q);
  }
}
const origin = (q) =>
  q.source === "sat-studio-transfer" ? edition.expansion : edition.skills;
questions("Practice", "Active", "content/math-practice.json", "04d6872");
questions("Protected exam","Active","content/section-choices.json","7557ac3");
questions("Protected exam","Active","content/section-numeric.json","7557ac3");
questions("Practice", "Active", "content/sat-questions.json", edition.core);
questions("Practice", "Active", "content/practice-skills.json", origin);
questions(
  "Practice",
  "Active",
  "content/context-practice.ts",
  edition.expansion,
  contextPractice,
);
questions(
  "Numeric drill bank",
  "Active",
  "content/sat-numeric.json",
  edition.core,
);
questions("Diagnostic", "Active", "content/diagnostic-skills.json", origin);
questions("Mastery", "Active", "content/mastery-skills.json", origin);
for (const name of [
  "exam-choices",
  "exam-numeric",
  "form-b-choices",
  "form-b-numeric",
])
  questions(
    "Protected exam",
    "Active",
    "content/" + name + ".json",
    name.startsWith("form-b") ? edition.expansion : edition.exams,
  );
questions(
  "Superseded items",
  "Archive",
  "content/archived-skills.json",
  edition.skills,
);
questions("Legacy choice", "Legacy", "questions.json", (q) =>
  q.id.startsWith("rw-rework-")
    ? "7a79307"
    : q.id.startsWith("rw-adaptive-")
      ? "6279314"
      : "78dd8e8",
);
questions(
  "Legacy numeric",
  "Legacy",
  "domain/math-response.ts",
  (q) => (Number(q.id.slice(5)) <= 12 ? "e6e8a9f" : "10d8cd9"),
  satExamMathInputQuestions,
);

const audit = summarizeContentGovernance(active);
assert.equal(audit.status, "healthy");
assert.equal(active.length, 1297);
assert.equal(practice.length, 637);
for (const item of active) {
  const skill = SAT_SKILLS.find((s) => s.id === item.skill);
  assert.equal(skill?.domain, item.category, item.id);
  assert.equal(skill?.section, item.section ?? "math", item.id);
  assert.match(item.difficulty, /^(easy|medium|hard)$/i);
  assert.ok(item.explanation.length >= 25);
}
const extraTerms = new Set(academicWords.map(([term]) => term));
const cards = addStarterVocabulary([], "2000-01-01");
assert.equal(new Set(cards.map((c) => c.term.toLowerCase())).size, 352);
for (const { id, term, definition, example } of cards) {
  const extra = extraTerms.has(term);
  register(
    id,
    "Vocabulary and flashcard",
    "Active",
    [extra ? "lib/content/academic-words.ts" : "lib/domain/vocabulary.ts"],
    extra ? edition.expansion : edition.starter,
    "Source review",
    { term, definition, example },
  );
}
const phase3 = new Set(phase3Lessons.map((l) => l.id));
for (const { checks, ...lesson } of CONCEPT_LESSONS) {
  const newer = phase3.has(lesson.id);
  const path = [
    newer ? "lib/content/sat-lessons.ts" : "lib/domain/concepts.ts",
  ];
  const skill = conceptLessonSkill(lesson);
  const ref = newer ? edition.core : edition.course;
  register(
    lesson.id,
    "Written lesson",
    "Active",
    path,
    ref,
    "Authoring note",
    lesson,
    skill,
  );
  for (const [i, check] of checks.entries())
    register(
      lesson.id + "-check-" + (i + 1),
      "Lesson check",
      "Active",
      path,
      ref,
      "Authoring note",
      check,
      skill,
    );
}
const refs = (ids) => ids.map((id) => ({ id, sha256: catalog.get(id).sha256 }));
const workshopPath = "lib/content/workshops.ts";
for (const w of workshops) {
  const video = "lib/content/lessons/" + w.skill + ".webm";
  register(
    "film-" + w.skill,
    "Video and transcript",
    "Active",
    [workshopPath, video],
    edition.expansion,
    "Studio production",
    { ...w, videoSha256: digest(read(video)) },
    w.skill,
  );
  const pool = practice.filter((q) => q.skill === w.skill);
  assert.ok(pool.length >= 5);
  register(
    "challenge-" + w.skill,
    "Practice challenge",
    "Active",
    [workshopPath, "features/study/SkillWorkshops.tsx"],
    edition.expansion,
    "Linked material",
    { skill: w.skill, count: 5, goal: 4, pool: refs(pool.map((q) => q.id)) },
    w.skill,
  );
}
for (const guide of guides)
  register(
    "guide-" + guide.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    "Study guide",
    "Active",
    [workshopPath],
    edition.expansion,
    "Source review",
    guide,
  );
for (const form of [DEMO_SAT_FORM, PRACTICE_FORM_B]) {
  const a = form === DEMO_SAT_FORM;
  const files = [
    a ? "lib/domain/demo-sat-form.ts" : "lib/domain/practice-form-b.ts",
  ];
  const ref = a ? edition.formA : edition.expansion;
  const modules = form.questionSets.map(refs);
  register(form.id, "Full exam", "Active", files, ref, "Linked material", {
    form,
    modules,
  });
  for (const [section, offset] of [
    ["rw", 0],
    ["math", 2],
  ])
    register(
      form.id + "-" + section,
      "Section exam",
      "Active",
      files,
      ref,
      "Linked material",
      { section, modules: modules.slice(offset, offset + 2) },
    );
}
for(const pair of SECTION_PAIRS){
  const modules=pair.questionSets.map(refs);
  for(const [section,index] of [["rw",0],["math",2]]) register(pair.id+"-"+section,
    "Independent section","Active",["lib/domain/section-sets.ts"],"7557ac3","Linked material",
    {section,modules:modules.slice(index,index+2)});
}
register(
  "diagnostic-draw",
  "Diagnostic assembly",
  "Active",
  ["lib/domain/diagnostic.ts", "lib/questions.ts"],
  edition.diagnostic,
  "Linked material",
  {
    sections: DIAGNOSTIC_SECTIONS,
    levels: DIAGNOSTIC_DIFFICULTIES,
    count: DIAGNOSTIC_QUESTION_COUNT,
    pool: refs(
      active
        .filter((q) => catalog.get(q.id).group === "Diagnostic")
        .map((q) => q.id),
    ),
  },
);

const rows = [...catalog.values()];
assert.equal(rows.filter((r) => r.rights === "No declaration").length, 144);
assert.equal(rows.filter((r) => r.state === "Archive").length, 106);
assert.equal(rows.length, 2046);
const csv = (lines) =>
  lines
    .map((line) =>
      line
        .map((value) => {
          const text = String(value);
          assert.ok(!/^[\s]*[=+@-]/.test(text), "Unsafe register cell");
          return '"' + text.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\n") + "\n";
const registerCsv = csv([
  [
    "Review ID",
    "Group",
    "Use",
    "Skill",
    "Difficulty",
    "Evidence",
    "History anchor",
    "Files",
    "SHA-256",
    "Academic review",
    "Rights review",
  ],
  ...rows.map((r) => [
    r.id,
    r.group,
    r.state,
    r.skill,
    r.difficulty,
    r.rights,
    r.ref,
    r.paths.join(" | "),
    r.sha256,
    "Pending",
    "Pending",
  ]),
]);
const coverageCsv = csv([
  [
    "Section",
    "Domain",
    "Skill",
    "Practice easy",
    "Practice medium",
    "Practice hard",
    "Numeric",
    "Diagnostic",
    "Mastery",
    "Exam",
    "Written lessons",
  ],
  ...SAT_SKILLS.map((skill) => {
    const count = (group) =>
      rows.filter((r) => r.group === group && r.skill === skill.id).length;
    return [
      skill.section,
      skill.domain,
      skill.label,
      ...["easy", "medium", "hard"].map(
        (tier) =>
          practice.filter(
            (q) => q.skill === skill.id && q.difficulty.toLowerCase() === tier,
          ).length,
      ),
      ...[
        "Numeric drill bank",
        "Diagnostic",
        "Mastery",
        "Protected exam",
        "Written lesson",
      ].map(count),
    ];
  }),
]);
const sourcesCsv = csv([
  ["File", "SHA-256"],
  ...[...sources].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
]);
const mode = process.argv[2] ?? "--check";
assert.ok(["--register", "--check", "--packet"].includes(mode));
for (const [file, expected] of [
  ["ITEMS.csv", registerCsv],
  ["FILES.csv", sourcesCsv],
  ["COVERAGE.csv", coverageCsv],
]) {
  const path = join(root, "docs/review", file);
  if (mode === "--register") writeFileSync(path, expected);
  else
    assert.ok(
      readFileSync(path, "utf8") === expected,
      "Stale " +
        file +
        ". Inspect the content change, then rebuild the register.",
    );
}
console.log(
  "PASS: " +
    rows.length +
    " review records with source references, " +
    sources.size +
    " files, 1297 current questions, 144 legacy records with missing rights declarations.",
);
if (mode === "--packet") {
  const dir = mkdtempSync(join(tmpdir(), "sat-content-review-"));
  const films = Object.fromEntries(
    workshops.map((w) => [
      w.skill,
      "data:video/webm;base64," +
        read("lib/content/lessons/" + w.skill + ".webm").toString("base64"),
    ]),
  );
  const packet = { revision: digest(registerCsv), rows, films };
  const template = read("scripts/review-template.html").toString();
  const html = template.replace("<!--DATA-->", () =>
    JSON.stringify(packet).replaceAll("<", "\\u003c"),
  );
  writeFileSync(join(dir, "index.html"), html, { mode: 0o600 });
  console.log(
    "Private assessment materials for authorized local review only. Open " +
      join(dir, "index.html"),
  );
}
