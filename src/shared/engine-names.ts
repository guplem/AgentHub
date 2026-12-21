// The four engines. `engine-port.ts` exports them too; this file keeps the setup schemas free of a cycle.
export const engineNames = ["claude-code", "codex", "antigravity", "pi"] as const;
export type EngineName = (typeof engineNames)[number];
