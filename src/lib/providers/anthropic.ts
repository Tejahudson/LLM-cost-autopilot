import Anthropic from "@anthropic-ai/sdk";
import type { ProviderCallResult } from "./types";

export async function callAnthropicModel(
  model: string,
  query: string,
  context?: string
): Promise<ProviderCallResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not configured");
  }

  const client = new Anthropic({ apiKey });
  const startedAt = Date.now();

  const userContent = context?.trim()
    ? `Context:\n${context.trim()}\n\nQuery:\n${query}`
    : query;

  const response = await client.messages.create({
    model,
    max_tokens: 1024,
    system:
      "You are a concise, accurate assistant behind an intelligent LLM Cost Autopilot gateway. Answer clearly and directly.",
    messages: [{ role: "user", content: userContent }],
  });

  const latencyMs = Date.now() - startedAt;
  const textParts = response.content
    .filter((block) => block.type === "text")
    .map((block) => ("text" in block ? block.text : ""));
  const answer = textParts.join("\n").trim() || "No response content generated.";

  return {
    answer,
    promptTokens: response.usage.input_tokens,
    completionTokens: response.usage.output_tokens,
    latencyMs,
    providerUsed: "anthropic",
  };
}
