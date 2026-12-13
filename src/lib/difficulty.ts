import type { DifficultyBand, DifficultyEstimate } from "@/types/router";

const TRIVIAL_MATH_REGEX =
  /^\s*(what\s+is\s+)?[\d\s+\-*/().^%=?]+\s*$/i;

const EXPERT_KEYWORDS = [
  "step-by-step",
  "step by step",
  "prove",
  "proof",
  "soundness",
  "distributed",
  "consensus",
  "raft",
  "paxos",
  "race condition",
  "concurrency",
  "zero-downtime",
  "architecture",
  "trade-off",
  "tradeoff",
  "security audit",
  "threat model",
  "optimize",
  "time complexity",
  "multi-region",
  "kubernetes",
  "cryptograph",
  "compiler",
];

const MEDIUM_KEYWORDS = [
  "why",
  "how does",
  "how do",
  "compare",
  "difference between",
  "explain",
  "debug",
  "sql",
  "query",
  "typescript",
  "python",
  "react",
  "postgres",
  "redis",
  "implement",
  "refactor",
  "analyze",
  "design",
];

const EASY_KEYWORDS = [
  "convert",
  "define",
  "capital of",
  "translate",
  "summarize",
  "list",
  "draft a",
  "what is",
  "who is",
  "when was",
];

function detectCategory(lower: string): string {
  if (TRIVIAL_MATH_REGEX.test(lower)) return "math_trivial";
  if (
    lower.includes("debug") ||
    lower.includes("error") ||
    lower.includes("stale") ||
    lower.includes("fix")
  ) {
    return "debugging";
  }
  if (
    lower.includes("sql") ||
    lower.includes("typescript") ||
    lower.includes("python") ||
    lower.includes("function") ||
    lower.includes("implement") ||
    lower.includes("```")
  ) {
    return "coding";
  }
  if (
    lower.includes("architecture") ||
    lower.includes("distributed") ||
    lower.includes("multi-region") ||
    lower.includes("migration") ||
    lower.includes("system design") ||
    lower.includes("compare")
  ) {
    return "system_design";
  }
  if (
    lower.includes("prove") ||
    lower.includes("analyze") ||
    lower.includes("step-by-step") ||
    lower.includes("race condition")
  ) {
    return "complex_reasoning";
  }
  if (lower.includes("summarize") || lower.includes("tldr")) {
    return "summarization";
  }
  if (lower.includes("draft") || lower.includes("email") || lower.includes("write a")) {
    return "writing";
  }
  if (
    lower.includes("what is") ||
    lower.includes("convert") ||
    lower.includes("list") ||
    lower.includes("capital")
  ) {
    return "factual_qa";
  }
  return "general";
}

export function scoreToBand(
  score: number,
  midThreshold: number,
  highThreshold: number
): DifficultyBand {
  if (score >= highThreshold) return "hard";
  if (score >= midThreshold) return "medium";
  return "easy";
}

export function estimateDifficultyHeuristic(
  query: string,
  context?: string,
  midThreshold = 0.45,
  highThreshold = 0.78
): DifficultyEstimate {
  const trimmed = query.trim();
  const fullText = context ? `${trimmed}\n${context.trim()}` : trimmed;
  const lower = fullText.toLowerCase();
  const reasons: string[] = [];

  // Immediate fast-path for trivial arithmetic
  if (TRIVIAL_MATH_REGEX.test(trimmed)) {
    reasons.push("Trivial arithmetic expression detected");
    return {
      score: 0.12,
      band: "easy",
      category: "math_trivial",
      reasons,
      method: "heuristic",
      classifierCostUsd: 0,
    };
  }

  let score = 0.2;

  // Length factor
  if (fullText.length < 40) {
    score -= 0.04;
    reasons.push("Short single-intent prompt (< 40 chars)");
  } else if (fullText.length > 260) {
    score += 0.24;
    reasons.push("Long prompt with substantial context (> 260 chars)");
  } else if (fullText.length > 110) {
    score += 0.12;
    reasons.push("Moderate prompt length (110–260 chars)");
  }

  // Multi-question / multi-clause complexity
  const questionMarks = (fullText.match(/\?/g) ?? []).length;
  const sentences = fullText.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  if (questionMarks > 1 || sentences >= 3) {
    score += 0.14;
    reasons.push("Multi-part or multi-sentence request");
  }

  // Code block or technical symbol density
  if (fullText.includes("```") || /[{};()=>]{3,}/.test(fullText)) {
    score += 0.18;
    reasons.push("Contains code syntax or structured technical block");
  }

  // Keyword matching
  const expertHits = EXPERT_KEYWORDS.filter((kw) => lower.includes(kw));
  if (expertHits.length > 0) {
    const boost = Math.min(0.45, 0.28 + (expertHits.length - 1) * 0.1);
    score += boost;
    reasons.push(`High-complexity terms: ${expertHits.slice(0, 3).join(", ")}`);
  }

  const mediumHits = MEDIUM_KEYWORDS.filter((kw) => lower.includes(kw));
  if (mediumHits.length > 0) {
    const boost = Math.min(0.32, 0.18 + (mediumHits.length - 1) * 0.06);
    score += boost;
    reasons.push(`Analytical/technical terms: ${mediumHits.slice(0, 3).join(", ")}`);
  }

  const easyHits = EASY_KEYWORDS.filter((kw) => lower.includes(kw));
  if (easyHits.length > 0 && expertHits.length === 0) {
    score -= 0.08;
    reasons.push(`Simple lookup/transform cue: ${easyHits[0]}`);
  }

  const clamped = Number(Math.max(0.05, Math.min(0.98, score)).toFixed(3));
  const band = scoreToBand(clamped, midThreshold, highThreshold);

  if (reasons.length === 0) {
    reasons.push("Baseline general-purpose query profile");
  }

  return {
    score: clamped,
    band,
    category: detectCategory(lower),
    reasons,
    method: "heuristic",
    classifierCostUsd: 0,
  };
}
