// The guided Google login: `agy acp --login` prints an address that works on any device, then
// takes the code that Google shows there. The program keeps the login.
import { SetupError, type LoginFlow, type LoginInput, type LoginStep } from "../../../shared/engine-setup.ts";
import type { PipeProcess } from "../../platform/pipe-process.ts";
import { short } from "../words.ts";
import type { ProgramOptions } from "./program.ts";

export interface LoginOptions extends Omit<ProgramOptions, "command"> {
  // Null: not installed.
  readonly command: readonly string[] | null;
}

const wrongCode = /token exchange failed|invalid_grant|malformed auth code/i;
const noNetwork = /no such host|dial tcp|network|timeout|connection/i;

export function startGoogleLogin(
  options: LoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): LoginFlow {
  let program: PipeProcess | null = null;
  const close = (): void => void program?.close(1_000);
  signal.addEventListener("abort", close, { once: true });

  // One run of the program takes one code: a refused code needs a new run, with a new address.
  const attempt = async (problem?: "wrong-code"): Promise<void> => {
    if (options.command === null) throw new SetupError("not-installed");
    const running = options.start([...options.command, "acp", "--login"], {
      cwd: options.cwd,
      environment: options.environment,
    });
    program = running;
    let words = "";
    let asked = false;
    for await (const line of running.lines) {
      const url = /https:\/\/\S+/.exec(line)?.[0];
      if (!asked && url !== undefined) {
        asked = true;
        if (signal.aborted) return;
        show({
          step: "open-url",
          url,
          code: null,
          where: "any-device",
          then: "paste",
          ...(problem === undefined ? {} : { problem }),
        });
      } else words = line;
    }
    const exitCode = await running.exited;
    if (signal.aborted) return;
    if (exitCode === 0) {
      show({ step: "done" });
      return;
    }
    const all = `${running.stderrTail()}\n${words}`.trim();
    if (asked && wrongCode.test(all)) {
      await attempt("wrong-code");
      return;
    }
    throw new SetupError(noNetwork.test(all) ? "network" : "failed", short(all, 300));
  };

  show({ step: "waiting" });
  void attempt().catch((error: unknown) => {
    if (signal.aborted) return;
    show({
      step: "failed",
      problem: error instanceof SetupError ? error.problem : "failed",
      detail: error instanceof SetupError ? error.detail : short(String(error), 300),
    });
  });
  return {
    advance: (input: LoginInput) => {
      if (input.kind === "code") {
        show({ step: "waiting" });
        program?.write(input.code.trim());
      }
      return Promise.resolve();
    },
  };
}
