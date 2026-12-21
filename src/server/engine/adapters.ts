// The real engine adapters: one line per adapter folder, sorted by name, such as
// `export { adapter as claudeCode } from "./claude-code/index.ts";`. None exists yet.
import type { EngineAdapter } from "./registry.ts";

export const adapters: readonly EngineAdapter[] = [];
