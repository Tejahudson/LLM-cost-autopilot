import OpenAI from "openai";
import type { ProviderCallResult } from "./types";

export async function callOpenAIModel(
  model: string,
  query: string,
  context?: string
): Promise<ProviderCallResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  const client = new OpenAI({ apiKey });
  const startedAt = Date.now();

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        "You are a concise, accurate assistant behind an intelligent LLM Cost Autopilot gateway. Answer clearly and directly.",
    },
  ];

  if (context?.trim()) {
    messages.push({ role: "user", content: `Context:\n${context.trim()}` });
  }
  messages.push({ role: "user", content: query });

  const completion = await client.chat.completions.create({
    model,
    messages,
    temperature: 0.3,
  });

  const latencyMs = Date.now() - startedAt;
  const answer =
    completion.choices[0]?.message?.content?.trim() ??
    "No response content generated.";

  return {
    answer,
    promptTokens: completion.usage?.prompt_tokens ?? Math.ceil(query.length / 4) + 24,
    completionTokens:
      completion.usage?.completion_tokens ?? Math.ceil(answer.length / 4),
    latencyMs,
    providerUsed: "openai",
  };
}
