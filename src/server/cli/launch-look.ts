// What a slow launch sees, for its log. On some Windows computers, a program from the Start menu waited many
// seconds for a server that others reached at once (issue 195), and the log did not tell why.
import { localUrl } from "../platform/local-server.ts";

const mostMs = 30_000;

export async function lookAtPort(port: number, lockHolder: number | null): Promise<string> {
  const began = performance.now();
  const lock = `The lock names ${lockHolder === null ? "nobody" : String(lockHolder)}.`;
  const after = (): string => `after ${String(Math.round(performance.now() - began))} ms`;
  try {
    const answer = await fetch(`${localUrl(port)}/api/desktop/status`, {
      signal: AbortSignal.timeout(mostMs),
    });
    const { pid } = (await answer.json()) as { pid?: unknown };
    return `The server answered ${after()}: ${String(answer.status)}, process ${String(pid)}. ${lock}`;
  } catch (error) {
    const reason = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    return `The server gave no answer ${after()}: ${reason.replace(/\.$/, "")}. ${lock}`;
  }
}
