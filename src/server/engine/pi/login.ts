// Pi's own login, from the page. Agent Hub starts `pi --mode rpc` with its login command, lists
// pi's providers for the person to choose, then plays the person's part of pi's login: each link,
// code and question goes to the page, and each answer goes back to pi. Pi saves the login in its
// own `auth.json`; no key stays in Agent Hub. Adapted from Eva (guplem/eva, MIT).
import type { LoginFlow, LoginOption, LoginStep } from "../../../shared/engine-setup.ts";
import { loginCommandName, loginRecordPrefix } from "./extensions.ts";
import type { PiProcess, PiRecord, PiStarter } from "./process.ts";
import { withoutAnthropicLogin } from "./program.ts";

export const commandsRequestId = "agenthub-login-commands";

export function hasLoginCommand(data: unknown): boolean {
  const commands = (data as { commands?: unknown } | undefined)?.commands;
  return (
    Array.isArray(commands) &&
    commands.some((command) => (command as { name?: unknown } | null)?.name === loginCommandName)
  );
}

export interface PiLoginOptions {
  readonly command: readonly string[] | null;
  readonly start: PiStarter;
  readonly loginExtensionFile: () => string;
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
}

interface Provider {
  readonly id: string;
  readonly name: string;
  readonly methods: readonly ("oauth" | "api_key")[];
}

function providersOf(value: unknown): Provider[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown): Provider[] => {
    const entry = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    const id = typeof entry["id"] === "string" ? entry["id"] : "";
    if (!/^[\w.-]{1,100}$/.test(id)) return [];
    const methods = (Array.isArray(entry["methods"]) ? entry["methods"] : []).filter(
      (method): method is "oauth" | "api_key" => method === "oauth" || method === "api_key",
    );
    return [{ id, name: typeof entry["name"] === "string" ? entry["name"] : id, methods }];
  });
}

// A login choice per provider and method. OpenRouter comes first: the product brief names it.
export function loginOptions(providers: readonly Provider[]): LoginOption[] {
  const options = providers.flatMap((provider) =>
    provider.methods.map((method): LoginOption => ({
      id: `${provider.id}:${method}`,
      label: provider.name,
      needs: method === "api_key" ? "key" : "account",
    })),
  );
  return options.sort(
    (a, b) => Number(b.id.startsWith("openrouter")) - Number(a.id.startsWith("openrouter")),
  );
}

// A record of the login command: a notice whose text starts with the prefix and holds JSON.
export function commandRecord(record: PiRecord): Record<string, unknown> | null {
  const message = record["message"] ?? record["title"];
  if (typeof message !== "string" || !message.startsWith(loginRecordPrefix)) return null;
  try {
    const value: unknown = JSON.parse(message.slice(loginRecordPrefix.length));
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function webAddress(value: unknown): string | null {
  return typeof value === "string" && /^https?:\/\/\S+$/.test(value) ? value : null;
}

export function startPiLogin(
  options: PiLoginOptions,
  show: (step: LoginStep) => void,
  signal: AbortSignal,
): LoginFlow {
  const failed = (problem: "not-installed" | "failed", detail = ""): void => {
    show({ step: "failed", problem, detail });
  };
  if (options.command === null) {
    queueMicrotask(() => {
      failed("not-installed");
    });
    return { advance: () => Promise.resolve() };
  }
  let pi: PiProcess;
  try {
    pi = options.start(
      // No --offline: pi may reach the provider during its login.
      [...options.command, "--mode", "rpc", "--no-session", "-e", options.loginExtensionFile()],
      { cwd: options.cwd, environment: withoutAnthropicLogin(options.environment) },
    );
  } catch (error) {
    queueMicrotask(() => {
      failed("failed", error instanceof Error ? error.message : String(error));
    });
    return { advance: () => Promise.resolve() };
  }
  signal.addEventListener("abort", () => void pi.close(0), { once: true });

  let providers: Provider[] = [];
  // Set by `advance` while the reader runs, so it lives in an object that both read.
  const picked: { provider: Provider | null } = { provider: null };
  let method: "oauth" | "api_key" = "api_key";
  let dialogId: string | null = null;
  let current: LoginStep = { step: "waiting" };
  let failure: string | null = null;
  let ended = false;
  const step = (next: LoginStep): void => {
    current = next;
    show(next);
  };

  // A question of pi's login. Any other dialog is cancelled, so pi never waits on it.
  const dialog = (record: PiRecord): void => {
    const id = record["id"];
    if (typeof id !== "string") return;
    const asked = commandRecord(record);
    if (asked === null || picked.provider === null) {
      pi.send({ type: "extension_ui_response", id, cancelled: true });
      return;
    }
    // The page shows one question: an older one that is still open would hold pi.
    if (dialogId !== null) pi.send({ type: "extension_ui_response", id: dialogId, cancelled: true });
    const kind = asked["kind"];
    if (record["method"] === "input" && kind !== "secret" && kind !== "manual_code") {
      // A plain text question, such as a company address, has a default: pi takes it on an empty answer.
      pi.send({ type: "extension_ui_response", id, value: "" });
      dialogId = null;
      return;
    }
    dialogId = id;
    if (record["method"] === "select") {
      const labels = (Array.isArray(record["options"]) ? record["options"] : []).filter(
        (label) => typeof label === "string",
      );
      step({
        step: "choose",
        options: labels.map((label) => ({ id: label, label, needs: "account" as const })),
      });
    } else if (kind === "manual_code" && current.step === "open-url") {
      // pi asks for the address or code that the provider's page showed.
      step({ ...current, then: "paste", where: "any-device" });
    } else if (kind === "manual_code") {
      step({ step: "enter-key", label: picked.provider.name, url: null });
    } else {
      step({ step: "enter-key", label: picked.provider.name, url: null });
    }
  };

  const event = (value: unknown): void => {
    const entry = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
    if (entry["type"] === "auth_url") {
      const url = webAddress(entry["url"]);
      // The provider's page sends the person back to pi on this computer, unless pi asks for a pasted code.
      if (url !== null) step({ step: "open-url", url, code: null, then: "wait", where: "this-computer" });
    } else if (entry["type"] === "device_code") {
      const url = webAddress(entry["verificationUri"]);
      const code = typeof entry["userCode"] === "string" ? entry["userCode"] : null;
      if (url !== null && code !== null)
        step({ step: "open-url", url, code, then: "wait", where: "any-device" });
    }
  };

  void (async () => {
    pi.send({ id: commandsRequestId, type: "get_commands" });
    try {
      for await (const record of pi.records) {
        if (record["type"] === "response" && record["id"] === commandsRequestId) {
          if (!hasLoginCommand(record["data"])) {
            failed(
              "failed",
              "This pi is too old for the login from the page. Install it again to update it.",
            );
            ended = true;
            break;
          }
          pi.send({ type: "prompt", message: `/${loginCommandName} list` });
          continue;
        }
        if (record["type"] !== "extension_ui_request") continue;
        if (record["method"] !== "notify") {
          dialog(record);
          continue;
        }
        const parsed = commandRecord(record);
        if (parsed === null) continue;
        const type = parsed["type"];
        if (type === "providers") providers = providersOf(parsed["providers"]);
        else if (type === "event") event(parsed["event"]);
        else if (type === "failed")
          failure = typeof parsed["message"] === "string" ? parsed["message"] : "pi gave no reason.";
        else if (type === "end" && picked.provider === null) {
          const choices = loginOptions(providers);
          if (choices.length === 0) failed("failed", failure ?? "pi lists no provider to log in to.");
          else step({ step: "choose", options: choices });
        } else if (type === "end") {
          ended = true;
          if (failure === null) step({ step: "done" });
          else failed("failed", failure);
          break;
        }
      }
    } catch {
      // A broken pipe ends the login like an exit does.
    }
    if (!ended && !signal.aborted) failed("failed", pi.stderrTail().trim().split("\n").at(-1) ?? "");
    await pi.close(2_000);
  })();

  return {
    advance: (input) => {
      if (input.kind === "choose" && picked.provider === null) {
        const [id = "", way = ""] = input.option.split(":");
        const provider = providers.find((item) => item.id === id);
        if (provider === undefined || (way !== "oauth" && way !== "api_key")) return Promise.resolve();
        picked.provider = provider;
        method = way;
        step({ step: "waiting" });
        pi.send({ type: "prompt", message: `/${loginCommandName} login ${provider.id} ${method}` });
        return Promise.resolve();
      }
      if (dialogId === null) return Promise.resolve();
      const value =
        input.kind === "choose" ? input.option : input.kind === "code" ? input.code.trim() : input.key.trim();
      pi.send({ type: "extension_ui_response", id: dialogId, value });
      dialogId = null;
      step({ step: "waiting" });
      return Promise.resolve();
    },
  };
}
