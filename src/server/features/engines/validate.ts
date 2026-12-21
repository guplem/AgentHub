import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EnginePort } from "../../../shared/engine-port.ts";
import type { SetupProblem, ValidateResult } from "../../../shared/engine-setup.ts";
import { runGuardedTurn } from "../../engine/turn.ts";

// Proves that an engine works: a real one-line turn in an empty folder. The same for every engine.

export interface ValidateOptions {
  readonly timeoutMs: number;
  readonly environment: Readonly<Record<string, string>>;
}

export const validatePrompt = "Reply with the single word: ready";

const usageLimit = /usage limit|rate limit|quota|out of credits|credit balance/i;

function failed(problem: SetupProblem, detail = ""): ValidateResult {
  return { ok: false, problem, detail };
}

export async function validateEngine(
  engine: EnginePort,
  options: Partial<ValidateOptions> = {},
): Promise<ValidateResult> {
  const status = await engine.setup.detect().catch(() => null);
  if (status?.installed !== true) return failed("not-installed");
  if (!status.loggedIn) return failed("login");
  const folder = await mkdtemp(join(tmpdir(), "agenthub-check-"));
  const controller = new AbortController();
  // Only the timer aborts this turn.
  const timer = setTimeout(() => {
    controller.abort();
  }, options.timeoutMs ?? 120_000);
  try {
    const turn = runGuardedTurn(
      engine,
      {
        agentFolder: folder,
        history: { kind: "new" },
        prompt: validatePrompt,
        fullTrust: false,
        environment: options.environment ?? {},
        requestApproval: () => Promise.resolve("deny"),
        askQuestions: () => Promise.resolve("declined"),
        signal: controller.signal,
      },
      { turnId: `check-${crypto.randomUUID().slice(0, 8)}` },
    );
    for await (const event of turn) {
      if (event.kind === "turn_finished") return { ok: true };
      if (event.kind === "turn_failed") {
        if (controller.signal.aborted) return failed("timeout");
        if (event.loginExpired === true) return failed("login", event.reason);
        if (usageLimit.test(event.reason)) return failed("usage-limit", event.reason);
        return failed("failed", event.reason);
      }
    }
    return failed("failed");
  } finally {
    clearTimeout(timer);
    // On Windows the program may hold the folder for a moment after the turn.
    await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
  }
}
