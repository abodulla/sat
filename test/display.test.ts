import test from "node:test";
import assert from "node:assert/strict";
import { validDisplayPatch } from "../lib/domain/display.ts";

test("student display sync cannot bypass the entitlement preference service", () => {
  assert.ok(validDisplayPatch({theme:"system",text:"large"}, "student"));
  for (const patch of [{sidebar:"collapsed"},{motion:"off"},{accent:"forest"},{alerts:"none"},{theme:"night"},{role:"admin"}]) {
    assert.equal(validDisplayPatch(patch, "student"),false);
  }
});

test("display controls accept only supported role-specific choices", () => {
  for (const role of ["admin","instructor","parent","center"]) {
    assert.ok(validDisplayPatch({accent:"forest",cards:"rounded",motion:"off",sidebar:"compact"},role));
    assert.equal(validDisplayPatch({alerts:"feedback"},role),role==="instructor");
    for (const patch of [{accent:"custom"},null,[],{theme:1},{constructor:"light"},{text:"small"}])
      assert.equal(validDisplayPatch(patch,role),false);
  }
});
