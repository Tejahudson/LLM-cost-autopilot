import type { ProviderName } from "@/types/router";

export interface ProviderCallResult {
  answer: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  providerUsed: ProviderName;
}
