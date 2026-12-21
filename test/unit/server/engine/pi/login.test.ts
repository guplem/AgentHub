import { expect, test } from "bun:test";
import { loginOptions, startPiLogin } from "../../../../../src/server/engine/pi/login.ts";
import type { LoginStep } from "../../../../../src/shared/engine-setup.ts";
import { scriptedPi, type Started } from "./scripted.ts";

const prefix = "agenthub-login:";
const notify = (record: Record<string, unknown>): Record<string, unknown> => ({
  type: "extension_ui_request",
  id: crypto.randomUUID(),
  method: "notify",
  message: prefix + JSON.stringify(record),
});
const providers = [
  { id: "github-copilot", name: "GitHub Copilot", methods: ["oauth"] },
  { id: "openrouter", name: "OpenRouter", methods: ["api_key"] },
];

function login(): { steps: LoginStep[]; started: Started; flow: ReturnType<typeof startPiLogin> } {
  const steps: LoginStep[] = [];
  const started: Started = { commands: [], sent: [] };
  const flow = startPiLogin(
    {
      command: ["pi"],
      start: scriptedPi(
        {
          reply: (prompt, send) => {
            if (prompt.endsWith(" list")) {
              send(notify({ type: "providers", providers }));
              send(notify({ type: "end" }));
            } else if (prompt.includes("openrouter api_key")) {
              send({
                type: "extension_ui_request",
                id: "k1",
                method: "input",
                title: prefix + JSON.stringify({ message: "API key", kind: "secret" }),
              });
            } else if (prompt.includes("github-copilot oauth")) {
              send({
                type: "extension_ui_request",
                id: "t1",
                method: "input",
                title:
                  prefix +
                  JSON.stringify({ message: "Enterprise domain (blank for github.com)", kind: "text" }),
              });
              send(
                notify({
                  type: "event",
                  event: {
                    type: "device_code",
                    verificationUri: "https://github.com/login/device",
                    userCode: "AB-12",
                  },
                }),
              );
            }
          },
        },
        started,
      ),
      loginExtensionFile: () => "/tmp/agenthub-login.ts",
      cwd: "/home/ana",
      environment: {},
    },
    (step) => steps.push(step),
    new AbortController().signal,
  );
  return { steps, started, flow };
}

const settle = (): Promise<void> => Bun.sleep(5);

test("the providers come as choices, OpenRouter first", () => {
  expect(
    loginOptions(providers.map((p) => ({ ...p, methods: p.methods as ("oauth" | "api_key")[] }))),
  ).toEqual([
    { id: "openrouter:api_key", label: "OpenRouter", needs: "key" },
    { id: "github-copilot:oauth", label: "GitHub Copilot", needs: "account" },
  ]);
});

test("a key login: choose, paste the key, and the key goes to pi only", async () => {
  const { steps, started, flow } = login();
  await settle();
  expect(steps.at(-1)?.step).toBe("choose");
  await flow.advance({ kind: "choose", option: "openrouter:api_key" });
  await settle();
  expect(steps.at(-1)).toEqual({ step: "enter-key", label: "OpenRouter", url: null });
  await flow.advance({ kind: "key", key: " sk-or-example " });
  expect(started.sent.at(-1)).toEqual({ type: "extension_ui_response", id: "k1", value: "sk-or-example" });
});

test("an account login shows the address and the code to type there", async () => {
  const { steps, flow } = login();
  await settle();
  await flow.advance({ kind: "choose", option: "github-copilot:oauth" });
  await settle();
  expect(steps.at(-1)).toEqual({
    step: "open-url",
    url: "https://github.com/login/device",
    code: "AB-12",
    then: "wait",
    where: "any-device",
  });
});

test("a plain text question takes pi's default, with nothing to type", async () => {
  const { started, flow } = login();
  await settle();
  await flow.advance({ kind: "choose", option: "github-copilot:oauth" });
  await settle();
  expect(started.sent).toContainEqual({ type: "extension_ui_response", id: "t1", value: "" });
});

test("a pi that ends before it lists its providers fails at once", async () => {
  const steps: LoginStep[] = [];
  startPiLogin(
    {
      command: ["pi"],
      start: scriptedPi({ crash: true }),
      loginExtensionFile: () => "/tmp/x.ts",
      cwd: "/",
      environment: {},
    },
    (step) => steps.push(step),
    new AbortController().signal,
  );
  await settle();
  expect(steps.at(-1)?.step).toBe("failed");
});
