// The real engine adapters: one entry per adapter folder, sorted by name.
import { adapter as claudeCode } from "./claude-code/index.ts";
import { adapter as codex } from "./codex/index.ts";
import { adapter as pi } from "./pi/index.ts";
import type { EngineAdapter } from "./registry.ts";

export const adapters: readonly EngineAdapter[] = [claudeCode, codex, pi];
