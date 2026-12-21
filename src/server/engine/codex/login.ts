// The guided ChatGPT login: Codex makes the address, notices the end of the login and keeps it.
import { SetupError, type LoginFlow, type LoginStep } from "../../../shared/engine-setup.ts";
import { RpcError, methodNotFound, textOf, type RpcPeer, type RpcRecord } from "../../platform/json-rpc.ts";
import { answerTimeoutMs, openAppServer, type AppServerOptions } from "./client.ts";
import { short } from "../words.ts";

export interface LoginOptions extends Omit<AppServerOptions, "command"> {
  // Null: not installed.
  readonly command: readonly string[] | null;
  // Whether this computer can show a browser.
  readonly hasBrowser: () => Promise<boolean>;
}

export function startChatGptLogin(
  options: LoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): LoginFlow {
  void run(options, show, signal).catch((error: unknown) => {
    if (signal.aborted) return;
    const words = error instanceof Error ? error.message : String(error);
    show({
      step: "failed",
      problem: error instanceof SetupError ? error.problem : "failed",
      detail: short(words, 300),
    });
  });
  // The person finishes on OpenAI's page: nothing comes back through the page.
  return { advance: () => Promise.resolve() };
}

async function run(
  options: LoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): Promise<void> {
  if (options.command === null) throw new SetupError("not-installed");
  show({ step: "waiting" });
  let loginId = "";
  // An end can come before the id of its login.
  const ends: RpcRecord[] = [];
  let wake: () => void = () => undefined;
  const peer = await openAppServer(
    { ...options, command: options.command },
    {
      request: () => Promise.reject(new RpcError(methodNotFound, "Only the login runs here.")),
      notification: (method, params) => {
        if (method !== "account/login/completed") return;
        ends.push(params);
        wake();
      },
    },
  );
  const close = (): void => void peer.close(1_000);
  signal.addEventListener("abort", close, { once: true });
  try {
    if (signal.aborted) return;
    const { step, id } = await begin(peer, await options.hasBrowser());
    loginId = id;
    show(step);
    const ended = new Promise<RpcRecord>((resolve) => {
      wake = (): void => {
        // An older login that this one replaced also ends: skip it.
        const mine = ends.find((end) => (end["loginId"] ?? loginId) === loginId);
        if (mine !== undefined) resolve(mine);
      };
      wake();
    });
    const result = await Promise.race([ended, peer.closed.then(() => null)]);
    if (result === null) throw new SetupError("failed", "The program ended.");
    if (result["success"] !== true) throw new SetupError("login", textOf(result["error"]));
    show({ step: "done" });
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
}

// The browser login returns to an address on this computer. The other login shows a code that works
// from any device, but the person must first allow it in their ChatGPT security settings: it is the
// way only when this computer has no browser, or cannot open the return address.
async function begin(peer: RpcPeer, hasBrowser: boolean): Promise<{ step: LoginStep; id: string }> {
  if (hasBrowser) {
    const started = await peer
      .request(
        "account/login/start",
        { type: "chatgpt", useHostedLoginSuccessPage: true, appBrand: "chatgpt" },
        answerTimeoutMs,
      )
      .catch(() => null);
    if (started !== null)
      return {
        id: textOf(started["loginId"]),
        step: {
          step: "open-url",
          url: textOf(started["authUrl"]),
          code: null,
          where: "this-computer",
          then: "wait",
        },
      };
  }
  const started = await peer
    .request("account/login/start", { type: "chatgptDeviceCode" }, answerTimeoutMs)
    .catch((error: unknown) => {
      const words = error instanceof Error ? error.message : String(error);
      const offline = /error sending request|dns|timed out|connection|network/i.test(words);
      throw new SetupError(offline ? "network" : "failed", words);
    });
  return {
    id: textOf(started["loginId"]),
    step: {
      step: "open-url",
      url: textOf(started["verificationUrl"]),
      code: textOf(started["userCode"]),
      where: "any-device",
      then: "wait",
    },
  };
}
