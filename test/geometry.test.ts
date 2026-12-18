import { test } from "node:test";
import assert from "node:assert/strict";
import { startGeometry, geometryProof } from "../lib/domain/geometry.ts";
import { parseImport } from "../lib/domain/backups.ts";
import { emptyData } from "../lib/domain/workspace.ts";

test("lab preserves units, square constraints and the exact Pythagorean relation", () => {
  const t = geometryProof(startGeometry);
  assert.deepEqual([t.a, t.b, t.c, t.area, t.angle], [4, 3, 5, 6, 36.87]);
  const s = geometryProof({
    ...startGeometry,
    shape: "square",
    part: "area",
  });
  assert.deepEqual([s.b, s.c, s.area, s.angle], [4, 5.66, 16, 45]);
  assert.equal(s.proof[3], "A = 16 cm²");
  assert.match(s.proof[0], /In a square grid/);
});
test("geometry resume is bounded, strips extra data and awards no mastery", () => {
  const restore = (extra: object) =>
    parseImport({ ...emptyData(), geometry: { ...startGeometry, ...extra } });
  assert.deepEqual(restore({ extra: "drop" }).geometry, startGeometry);
  assert.deepEqual(restore({ arabic: true, step: 2 }).geometry, { ...startGeometry, step: 2 });
  assert.equal(restore({ height: 0 }).geometry, undefined);
  assert.equal(restore({ step: 200 }).geometry, undefined);
  assert.deepEqual(restore({ step: 2 }).practices, []);
});
