import postgres, { type Sql } from "postgres";
import { requireEnv } from "./env";

declare global {
  var __sql: Sql | undefined;
}

// Created on first use so importing this module (e.g. during `next build`)
// does not require DATABASE_URL. prepare:false keeps it compatible with
// Supabase's transaction pooler. Reused across hot reloads in dev.
function connect(): Sql {
  if (globalThis.__sql) return globalThis.__sql;
  const client = postgres(requireEnv("DATABASE_URL"), {
    prepare: false,
    max: 5,
    idle_timeout: 20,
  });
  if (process.env.NODE_ENV !== "production") globalThis.__sql = client;
  return client;
}

let instance: Sql | undefined;
const get = () => (instance ??= connect());

export const sql: Sql = new Proxy(function () {} as unknown as Sql, {
  apply: (_target, _thisArg, args) => (get() as unknown as (...a: unknown[]) => unknown)(...args),
  get: (_target, prop) => {
    const real = get() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(real) : value;
  },
});
