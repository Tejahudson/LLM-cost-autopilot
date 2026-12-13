import type { StorageAdapter } from "./interface";
import { LocalDemoStorageAdapter } from "./local";
import { SupabaseStorageAdapter } from "./supabase";

let cachedAdapter: StorageAdapter | null = null;

export function getStorageAdapter(): StorageAdapter {
  if (cachedAdapter) {
    return cachedAdapter;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseKey) {
    cachedAdapter = new SupabaseStorageAdapter(supabaseUrl, supabaseKey);
  } else {
    cachedAdapter = new LocalDemoStorageAdapter();
  }

  return cachedAdapter;
}

export function resetStorageAdapterForTests(): void {
  cachedAdapter = null;
}
