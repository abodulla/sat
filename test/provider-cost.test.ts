import assert from "node:assert/strict";
import test from "node:test";
import { reportedCost, addUsage } from "../lib/domain/provider-cost.ts";

const fixture = {
  usage: {
    prompt_tokens: 100,
    completion_tokens: 20,
    prompt_tokens_details: { cached_tokens: 40 },
  },
};
const table = JSON.stringify({ model: { input: 2, cached: 1, output: 5 } });
test("calculate operator costs for cached input, ordinary input and tool rounds independently", () => {
  const actual = reportedCost(fixture, "model", table);
  assert.deepEqual(actual, {
    responses: 1,
    reported: 1,
    priced: 1,
    input: 100,
    cached: 40,
    output: 20,
    estimatedUsd: 0.00026,
  });
  const total = addUsage(actual, actual);
  assert.equal(total.responses, 2);
  assert.equal(total.estimatedUsd, 0.00052);
  assert.equal(actual.responses, 1);
});
test("absent usage and invalid counts never establish a measured zero price", () => {
  for (const usage of [
    undefined,
    {},
    { prompt_tokens: 1, completion_tokens: -1 },
    { prompt_tokens: 1, completion_tokens: 2.2 },
    {
      prompt_tokens: 1,
      completion_tokens: 0,
      prompt_tokens_details: { cached_tokens: 3 },
    },
  ]) {
    const entry = reportedCost({ usage }, "model", table);
    assert.equal(entry.responses, 1);
    assert.equal(entry.reported, 0);
    assert.equal(entry.priced, 0);
  }
});
test("an incomplete or misconfigured tariff leaves the response unpriced", () => {
  for (const raw of [
    undefined,
    "{",
    "null",
    JSON.stringify({ wrong: { input: 1, cached: 1, output: 1 } }),
    JSON.stringify({ model: { input: 1, output: 1 } }),
    JSON.stringify({ model: { input: -1, cached: 1, output: 1 } }),
  ]) {
    const entry = reportedCost(fixture, "model", raw);
    assert.equal(entry.reported, 1);
    assert.equal(entry.priced, 0);
  }
  const free = reportedCost(
    fixture,
    "model",
    JSON.stringify({ model: { input: 0, output: 0, cached: 0 } }),
  );
  assert.equal(free.priced, 1);
  assert.equal(free.estimatedUsd, 0);
  assert.equal(addUsage(free, reportedCost(fixture, "model")).priced, 1);
  assert.throws(() => addUsage(free, { ...free, reported: 4 }));
});
