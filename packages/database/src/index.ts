import type { DataStore } from "./store";
import { getMemoryStore } from "./memory";
import { PostgresStore } from "./postgres";

export type { DataStore } from "./store";
export { ActiveKnowledgeJobError, PlanLimitError } from "./store";
export { MemoryStore, getMemoryStore } from "./memory";
export { PostgresStore } from "./postgres";
export { DEMO, DEMO_SETTINGS } from "./seed";
export { seedMemoryStore } from "./seed";

const g = globalThis as unknown as { __webassistPgStore?: PostgresStore };

/** Chooses the adapter from DATA_STORE. Memory is the zero-config dev default; Postgres is required in production. */
export function createStore(env: Record<string, string | undefined> = process.env): DataStore {
  if (env.DATA_STORE === "postgres") {
    if (!env.DATABASE_URL) throw new Error("DATA_STORE=postgres requires DATABASE_URL");
    if (!g.__webassistPgStore) {
      g.__webassistPgStore = PostgresStore.fromUrl(env.DATABASE_URL);
    } else if (Object.getPrototypeOf(g.__webassistPgStore) !== PostgresStore.prototype) {
      Object.setPrototypeOf(g.__webassistPgStore, PostgresStore.prototype);
    }
    return g.__webassistPgStore;
  }
  if (env.NODE_ENV === "production" && env.ALLOW_MEMORY_STORE !== "true") {
    throw new Error("The in-memory store is for development only. Set DATA_STORE=postgres in production.");
  }
  return getMemoryStore();
}
