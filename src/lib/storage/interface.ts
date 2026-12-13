import type {
  AlertEvent,
  BudgetState,
  RouterLog,
  RoutingPolicy,
} from "@/types/router";

export interface StorageAdapter {
  readonly mode: "supabase" | "local_demo";
  getPolicy(): Promise<RoutingPolicy>;
  updatePolicy(patch: Partial<RoutingPolicy>): Promise<RoutingPolicy>;
  getBudgetState(periodKey: string, defaultLimitUsd: number): Promise<BudgetState>;
  incrementBudgetUsage(
    periodKey: string,
    limitUsd: number,
    costUsd: number
  ): Promise<BudgetState>;
  resetBudget(periodKey: string, limitUsd: number): Promise<BudgetState>;
  insertLog(log: Omit<RouterLog, "id" | "createdAt">): Promise<RouterLog>;
  getLogs(limit?: number): Promise<RouterLog[]>;
  insertAlert(alert: Omit<AlertEvent, "id" | "createdAt">): Promise<AlertEvent>;
  getAlerts(limit?: number): Promise<AlertEvent[]>;
  reseedDemo?(): Promise<void>;
}
