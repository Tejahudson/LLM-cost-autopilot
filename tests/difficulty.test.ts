import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { estimateDifficultyHeuristic } from "../src/lib/difficulty";

describe("estimateDifficultyHeuristic", () => {
  it("classifies trivial arithmetic as easy with math_trivial category", () => {
    const res = estimateDifficultyHeuristic("What is 2 + 2?");
    assert.equal(res.band, "easy");
    assert.equal(res.category, "math_trivial");
    assert.ok(res.score < 0.3);
  });

  it("classifies short unit conversions as easy", () => {
    const res = estimateDifficultyHeuristic("Convert 100°F to Celsius");
    assert.equal(res.band, "easy");
    assert.ok(res.score < 0.45);
  });

  it("classifies technical comparison queries as medium", () => {
    const res = estimateDifficultyHeuristic(
      "Compare Redis INCRBY vs Postgres advisory locks for rate limiting"
    );
    assert.equal(res.band, "medium");
    assert.ok(res.score >= 0.45 && res.score < 0.78);
  });

  it("classifies multi-step distributed architecture prompts as hard", () => {
    const res = estimateDifficultyHeuristic(
      "Explain step-by-step how to prove safety and design zero-downtime multi-region Postgres replication without race conditions."
    );
    assert.equal(res.band, "hard");
    assert.ok(res.score >= 0.78);
  });
});
