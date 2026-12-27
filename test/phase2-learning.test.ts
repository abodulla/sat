import test from "node:test";
import assert from "node:assert/strict";
import { parseImport } from "../lib/domain/backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import {
  geometryProof,
  geometryState,
  parts,
  shapes,
  startGeometry,
  type Shape,
  type Part,
} from "../lib/domain/geometry.ts";
import { SAT_SKILLS } from "../lib/domain/sat-skills.ts";
import { CONCEPT_LESSONS, conceptLessonSkill } from "../lib/domain/concepts.ts";
import { workshops } from "../lib/content/workshops.ts";
import {
  addStarterVocabulary,
  addVocabularyCard,
  createVocabularyCard,
  reviewVocabularyCard,
  dueVocabularyCards,
} from "../lib/domain/vocabulary.ts";

test("all eight lab shapes calculate areas and volumes without rounding intermediate lengths", () => {
  const expected: Record<Shape, [number, number]> = {
    triangle: [6, 0],
    square: [16, 0],
    rectangle: [12, 0],
    circle: [50.27, 0],
    cube: [96, 64],
    cylinder: [175.93, 150.8],
    cone: [113.1, 50.27],
    sphere: [201.06, 268.08],
  };
  for (const shape of Object.keys(shapes) as Shape[]) {
    for (const part of Object.keys(parts[shape]) as Part[]) {
      const state = { ...startGeometry, shape, part };
      assert.deepEqual(geometryState(state), state);
      const { proof, area, volume, skill } = geometryProof(state);
      assert.deepEqual([area, volume], expected[shape]);
      assert.equal(proof.length, 4);
      assert.match(
        proof[3],
        part === "angle"
          ? /°$/
          : part === "area"
            ? /cm²$/
            : part === "volume"
              ? /cm³$/
              : /cm$/,
      );
      assert.ok(
        SAT_SKILLS.some(
          (item) =>
            item.domain === "Geometry & Trigonometry" && item.id === skill,
        ),
      );
      for (const [base, height] of [
        [1, 1],
        [1, 12],
        [12, 1],
        [12, 12],
      ]) {
        assert.doesNotMatch(
          geometryProof({ ...state, base, height }).proof.join(" "),
          /undefined|NaN|Infinity/,
        );
      }
    }
  }
  const cone = geometryProof({
    ...startGeometry,
    shape: "cone",
    part: "angle",
  });
  assert.equal(cone.angle, 53.13);
  assert.equal(cone.proof[3], "θ ≈ 53.13°");
  const cube = geometryProof({
    ...startGeometry,
    shape: "cube",
    part: "diagonal",
  });
  assert.equal(cube.c, 6.93);
  assert.equal(cube.proof[3], "d ≈ 6.93 cm");
});

test("camera, current proof and exploration progress survive backups with constrained dimensions", () => {
  const geometry = {
    ...startGeometry,
    shape: "sphere",
    part: "volume",
    step: 1,
    explored: Object.keys(shapes),
    camera: { yaw: 180, pitch: 45, zoom: 130 },
  };
  const restore = (fields: object) =>
    parseImport({ ...emptyData(), geometry: { ...geometry, ...fields } })
      .geometry;
  assert.deepEqual(restore({}), geometry);
  assert.equal(
    restore({ camera: { ...geometry.camera, yaw: 720 } })?.camera,
    undefined,
  );
  for (const invalid of [
    { shape: "constructor" },
    { part: "slant" },
    { part: "valueOf" },
    { height: 0 },
    { base: 13 },
    { step: -1 },
    { explored: ["ellipse"] },
  ])
    assert.equal(restore(invalid), undefined);
});

test("lesson and video checkpoints restore valid data without creating attempts", () => {
  const lessonResume = {
    lessonId: CONCEPT_LESSONS[0].id,
    index: 1,
    answers: [1, -1],
  };
  const videoResume = { skill: workshops[0].skill, seconds: 48 };
  const data = { ...emptyData(), lessonResume, videoResume };
  assert.deepEqual(parseImport(JSON.parse(JSON.stringify(data))), data);
  assert.deepEqual(
    parseImport({
      ...data,
      lessonResume: { ...lessonResume, answers: [0, 4] },
      videoResume: { ...videoResume, seconds: -9 },
    }),
    emptyData(),
  );
  assert.deepEqual(
    parseImport({
      ...data,
      lessonResume: { ...lessonResume, index: 2 },
      videoResume: { ...videoResume, skill: "unknown" },
    }),
    emptyData(),
  );
});

test("every lesson and transcript maps to a current SAT practice skill in the same section and domain", () => {
  for (const lesson of CONCEPT_LESSONS) {
    const target = SAT_SKILLS.find(
      (skill) => skill.id === conceptLessonSkill(lesson),
    );
    assert.ok(target, lesson.id);
    assert.equal(target.section, lesson.section);
    assert.equal(target.domain, lesson.category);
  }
  for (const item of workshops) {
    assert.ok(item.cards.length >= 3);
    assert.ok(item.cards.every(([title, text]) => title && text));
    assert.ok(SAT_SKILLS.some((skill) => skill.id === item.skill));
  }
});

test("contextual cards preserve custom decks, due dates and history across restores and prevent normalized duplicates", () => {
  const day = "2026-12-20";
  const card = createVocabularyCard(
    "bolster",
    "strengthen",
    "They bolster the argument.",
    "id",
    day,
    "custom",
    " Evidence ",
  );
  const saved = addVocabularyCard([], card);
  assert.throws(
    () =>
      addVocabularyCard(saved, { ...card, id: "second", term: " BOLSTER " }),
    /already/,
  );
  const starter = addStarterVocabulary(
    saved,
    day,
    new Set(["vocabulary:refute"]),
  );
  assert.equal(starter.filter((item) => item.term === "bolster").length, 1);
  assert.ok(!starter.some((item) => item.term === "refute"));
  const reviewed = reviewVocabularyCard(saved[0], "good", day);
  const restored = parseImport({
    ...emptyData(),
    vocabulary: [reviewed],
  }).vocabulary!;
  assert.deepEqual(restored, [reviewed]);
  assert.equal(restored[0].deck, "Evidence");
  assert.equal(dueVocabularyCards(restored, day).length, 0);
  assert.equal(dueVocabularyCards(restored, "2026-12-21").length, 1);
});
