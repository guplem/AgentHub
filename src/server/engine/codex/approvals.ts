// Answers the questions that Codex sends to its client. Its sandbox lets a command work freely in
// the agent's folder, so what arrives here wants to leave the folder, or looks risky to Codex. The
// shared policy lets the second kind run when it stays inside; the person decides the rest.
import { posix, win32 } from "node:path";
import type { ActionKind } from "../../../shared/engine-events.ts";
import { methodNotFound, recordOf, RpcError, type RpcRecord } from "../../platform/json-rpc.ts";
import { commandStaysInside, isInside } from "../permissions.ts";
import type { PushTurn } from "../push-turn.ts";
import { answerText, changedPaths, commandOf, requestQuestions, short, shownPath, textOf } from "./map.ts";
import type { MapOptions } from "./map.ts";

export interface Action {
  readonly inside: boolean;
  readonly kind: ActionKind;
  readonly summary: string;
}

export function describeCommand(params: RpcRecord, options: MapOptions): Action {
  const host = textOf(recordOf(params["networkApprovalContext"])["host"]);
  if (host !== "") return { inside: false, kind: "network", summary: `Open ${short(host)}` };
  const command = commandOf(params);
  // A reason or more permissions: the model asks to run it outside the sandbox.
  const leaves = textOf(params["reason"]) !== "" || (params["additionalPermissions"] ?? null) !== null;
  const cwd = textOf(params["cwd"]) || options.folder;
  return {
    inside:
      !leaves &&
      command !== "" &&
      isInside(options.folder, cwd, options.platform) &&
      commandStaysInside(options.folder, command, options.platform),
    kind: "run-command",
    summary: `Run: ${short(command)}`,
  };
}

export function describeChange(paths: readonly string[], options: MapOptions): Action {
  const { folder, platform } = options;
  const join = (platform === "win32" ? win32 : posix).join;
  // The program's own settings: a write there could let later actions skip the questions.
  const free = (path: string): boolean =>
    isInside(folder, path, platform) && !isInside(join(folder, ".codex"), path, platform);
  const outside = paths.filter((path) => !free(path));
  const shown = (outside.length > 0 ? outside : paths).map((path) => shownPath(path, options));
  return {
    inside: paths.length > 0 && outside.length === 0,
    kind: "write-outside",
    summary: `Write to ${short(shown.join(", "))}`,
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

export function describePermissions(params: RpcRecord): Action {
  const files = recordOf(recordOf(params["permissions"])["fileSystem"]);
  const write = strings(files["write"]);
  const read = strings(files["read"]);
  if (write.length > 0)
    return { inside: false, kind: "write-outside", summary: `Write to ${short(write.join(", "))}` };
  if (read.length > 0)
    return { inside: false, kind: "read-outside", summary: `Read ${short(read.join(", "))}` };
  if (recordOf(recordOf(params["permissions"])["network"])["enabled"] === true)
    return { inside: false, kind: "network", summary: "Use the internet" };
  return {
    inside: false,
    kind: "other",
    summary: short(textOf(params["reason"])) || "Do more on this computer",
  };
}

export interface ApprovalContext {
  readonly turn: PushTurn;
  readonly options: MapOptions;
  // The item that a request talks about, from its `item/started`.
  readonly item: (id: string) => RpcRecord;
}

export async function answerRequest(
  method: string,
  params: RpcRecord,
  { turn, options, item }: ApprovalContext,
): Promise<RpcRecord> {
  const allowed = (name: string, action: Action): Promise<boolean> =>
    action.inside ? Promise.resolve(true) : turn.approve(name, action);
  switch (method) {
    case "item/commandExecution/requestApproval": {
      const ok = await allowed("command", describeCommand(params, options));
      return { decision: ok ? "accept" : "decline" };
    }
    case "item/fileChange/requestApproval": {
      const root = textOf(params["grantRoot"]);
      const paths = [...changedPaths(item(textOf(params["itemId"]))), ...(root === "" ? [] : [root])];
      return { decision: (await allowed("edit", describeChange(paths, options))) ? "accept" : "decline" };
    }
    case "item/permissions/requestApproval": {
      const ok = await allowed("permissions", describePermissions(params));
      const wanted = Object.entries(recordOf(params["permissions"])).filter(([, value]) => value !== null);
      return { permissions: ok ? Object.fromEntries(wanted) : {}, scope: "turn" };
    }
    case "item/tool/requestUserInput": {
      const questions = requestQuestions(params);
      const answers = await turn.ask("question", questions);
      const ids = (Array.isArray(params["questions"]) ? params["questions"] : []).map((question: unknown) =>
        textOf(recordOf(question)["id"]),
      );
      return {
        answers: Object.fromEntries(
          answers === null
            ? []
            : ids.map((id, index) => [id, { answers: [answerText(questions[index], answers[index])] }]),
        ),
      };
    }
    case "mcpServer/elicitation/request": {
      // A tool of another program asks to run: a form with no field to fill in.
      const fields = recordOf(recordOf(params["requestedSchema"])["properties"]);
      const plain = params["mode"] !== "url" && Object.keys(fields).length === 0;
      const message = short(textOf(params["message"])) || `Use ${textOf(params["serverName"])}`;
      const ok = plain && (await turn.approve("tool", { kind: "other", summary: message }));
      return { action: ok ? "accept" : "decline", content: ok ? {} : null, _meta: null };
    }
    default:
      throw new RpcError(methodNotFound, `Agent Hub does not answer ${method}.`);
  }
}
