import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  evaluateBudgetPolicy,
  resetRateLimiterForTests,
} from "../src/lib/budget";
import { getDefaultPolicy } from "../src/lib/storage/local";
import type { BudgetState } from "../src/types/router";

describe("evaluateBudgetPolicy", () => {
  const baseBudget: BudgetState = {
    periodKey: "2026-12",
    limitUsd: 100,
    usedUsd: 25,
    requestCount: 10,
    updatedAt: new Date().toISOString(),
  };

  it("returns normal mode when below softCapPct", () => {
    const policy = getDefaultPolicy();
    const res = evaluateBudgetPolicy(baseBudget, policy);
    assert.equal(res.mode, "normal");
    assert.equal(res.shouldReject, false);
    assert.equal(res.effectiveThresholds.mid, policy.difficultyThresholdMid);
  });

  it("tightens thresholds when crossing softCapPct", () => {
    const policy = getDefaultPolicy();
    const res = evaluateBudgetPolicy({ ...baseBudget, usedUsd: 85 }, policy);
    assert.equal(res.mode, "throttled");
    assert.equal(res.shouldReject, false);
    assert.ok(res.effectiveThresholds.mid > policy.difficultyThresholdMid);
    assert.ok(res.effectiveThresholds.high > policy.difficultyThresholdHigh);
  });

  it("forces cheap-only routing at 100% budget when hardCapBehavior is cheap_only", () => {
    const policy = { ...getDefaultPolicy(), hardCapBehavior: "cheap_only" as const };
    const res = evaluateBudgetPolicy({ ...baseBudget, usedUsd: 100 }, policy);
    assert.equal(res.mode, "capped");
    assert.equal(res.shouldReject, false);
    assert.ok(res.effectiveThresholds.mid > 1);
  });

  it("marks shouldReject=true at 100% budget when hardCapBehavior is reject", () => {
    const policy = { ...getDefaultPolicy(), hardCapBehavior: "reject" as const };
    const res = evaluateBudgetPolicy({ ...baseBudget, usedUsd: 100.5 }, policy);
    assert.equal(res.mode, "capped");
    assert.equal(res.shouldReject, true);
  });
});

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  it("allows requests within limit and blocks once exceeded", () => {
    const now = 1_700_000_000_000;
    assert.equal(checkRateLimit("user-1", 2, now).allowed, true);
    assert.equal(checkRateLimit("user-1", 2, now + 1000).allowed, true);
    assert.equal(checkRateLimit("user-1", 2, now + 2000).allowed, false);
    assert.equal(checkRateLimit("user-1", 2, now + 62_000).allowed, true);
  });
});
