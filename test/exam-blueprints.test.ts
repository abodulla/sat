import test from "node:test";
import assert from "node:assert/strict";
import { EXAM_BLUEPRINTS, examQuestionCoverage } from "../lib/domain/exam-blueprints.ts";

test("SAT is the only supported full-exam blueprint", () => {
  assert.equal(EXAM_BLUEPRINTS.length, 1);
  const sat = EXAM_BLUEPRINTS[0];
  assert.equal(sat.id, "sat");
  assert.equal(sat.modules.reduce((sum, module) => sum + module.questions, 0), 98);
  assert.equal(sat.modules.reduce((sum, module) => sum + module.minutes, 0), 134);
  const coverage = examQuestionCoverage(sat, []);
  assert.equal(coverage.questionCountReady, false);
  assert.deepEqual(coverage.required, { rw: 54, math: 44 });
  assert.deepEqual(coverage.requiredMathTypes, { multipleChoice: 32, numeric: 12 });
  assert.deepEqual(
    sat.domainTargets?.map(section => section.domains.reduce((sum, domain) => sum + domain.questions, 0)),
    [54, 44],
  );
  assert.deepEqual(
    sat.domainTargets?.[1].domains.map(domain => domain.questions),
    [16, 15, 7, 6],
  );
});

test("SAT coverage checks multiple-choice and numeric Math banks independently", () => {
  const sat = EXAM_BLUEPRINTS[0];
  const choiceBank = [
    ...Array.from({ length: 62 }, (_, index) => ({ id: "rw-" + index, section: "rw" as const })),
    ...Array.from({ length: 58 }, (_, index) => ({ id: "math-" + index, section: "math" as const })),
  ];
  const numericBank = Array.from({ length: 24 }, (_, index) => ({ id: "grid-" + index }));

  const coverage = examQuestionCoverage(sat, choiceBank, numericBank);
  assert.equal(coverage.questionCountReady, true);
  assert.deepEqual(coverage.available, { rw: 62, math: 82 });
  assert.deepEqual(coverage.availableMathTypes, { multipleChoice: 58, numeric: 24 });
  assert.deepEqual(coverage.shortage, { rw: 0, math: 0 });
  assert.deepEqual(coverage.shortageMathTypes, { multipleChoice: 0, numeric: 0 });
});

test("plentiful Math multiple-choice questions cannot hide a numeric-entry shortage", () => {
  const sat = EXAM_BLUEPRINTS[0];
  const choiceBank = [
    ...Array.from({ length: 54 }, (_, index) => ({ id: "rw-" + index, section: "rw" as const })),
    ...Array.from({ length: 58 }, (_, index) => ({ id: "math-" + index, section: "math" as const })),
  ];
  const numericBank = Array.from({ length: 11 }, (_, index) => ({ id: "grid-" + index }));

  const coverage = examQuestionCoverage(sat, choiceBank, numericBank);
  assert.equal(coverage.questionCountReady, false);
  assert.equal(coverage.shortageMathTypes.numeric, 1);
  assert.equal(coverage.shortageMathTypes.multipleChoice, 0);
});
