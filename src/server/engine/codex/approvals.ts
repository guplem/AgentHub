// Answers the questions that Codex sends to its client. Its sandbox lets commands and edits work
// freely in the agent's folder, so what arrives here wants to run outside the sandbox, or looks
// risky to Codex. The two look the same when the model gives no reason, so the person decides.
import { posix, win32 } from "node:path";
import { methodNotFound, recordOf, RpcError, type RpcRecord } from "../../platform/json-rpc.ts";
import { commandStaysInside, isInside, type ToolAction } from "../permissions.ts";
import type { PushTurn } from "../push-turn.ts";
import {
  answerText,
  changedPaths,
  commandOf,
  listOf,
  requestQuestions,
  short,
  shownPath,
  textOf,
} from "./map.ts";
import type { MapOptions } from "./map.ts";

// One plain delete, with no other command beside it: Codex asks about it also inside the folder.
const plainDelete = /^(?:rm|rmdir|del|Remove-Item)\s[^;&|<>$`(){}\n]*$/i;

export function describeCommand(params: RpcRecord, options: MapOptions): ToolAction {
  const host = textOf(recordOf(params["networkApprovalContext"])["host"]);
  if (host !== "") return { inside: false, kind: "network", summary: `Open ${short(host)}` };
  const command = commandOf(params);
  const cwd = textOf(params["cwd"]) || options.folder;
  return {
    inside:
      textOf(params["reason"]) === "" &&
      (params["kind"] ?? "command") === "command" &&
      plainDelete.test(command) &&
      isInside(options.folder, cwd, options.platform) &&
      commandStaysInside(options.folder, command, options.platform),
    kind: "run-command",
    summary: `Run: ${short(command)}`,
  };
}

// `retry`: the sandbox refused the change, such as one through a link to another folder, and Codex
// wants to make it outside the sandbox.
export function describeChange(paths: readonly string[], retry: boolean, options: MapOptions): ToolAction {
  const { folder, platform } = options;
  const { join, resolve } = platform === "win32" ? win32 : posix;
  // The program's own settings: a write there could let later actions skip the questions.
  const free = (path: string): boolean =>
    isInside(folder, path, platform) && !isInside(join(folder, ".codex"), resolve(folder, path), platform);
  const outside = paths.filter((path) => !free(path));
  const shown = (outside.length > 0 ? outside : paths).map((path) => shownPath(path, options));
  return {
    inside: !retry && paths.length > 0 && outside.length === 0,
    kind: "write-outside",
    summary: `Write to ${short(shown.join(", "))}`,
  };
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];
}

// What a permission request wants, one action per kind: the person answers each one.
export function describePermissions(params: RpcRecord): { files: ToolAction[]; network: ToolAction | null } {
  const wanted = recordOf(params["permissions"]);
  const files = recordOf(wanted["fileSystem"]);
  const paths = (access: "read" | "write"): string[] => [
    ...strings(files[access]),
    ...listOf(files["entries"])
      .filter((entry) => entry["access"] === access)
      .map((entry) => {
        const path = recordOf(entry["path"]);
        return textOf(path["path"]) || textOf(path["pattern"]) || "other folders";
      }),
  ];
  const actions: ToolAction[] = [];
  const write = paths("write");
  const read = paths("read");
  if (write.length > 0)
    actions.push({ inside: false, kind: "write-outside", summary: `Write to ${short(write.join(", "))}` });
  if (read.length > 0)
    actions.push({ inside: false, kind: "read-outside", summary: `Read ${short(read.join(", "))}` });
  const online = recordOf(wanted["network"])["enabled"] === true;
  return {
    files: actions,
    network: online ? { inside: false, kind: "network", summary: "Use the internet" } : null,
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
  const allowed = (name: string, action: ToolAction): Promise<boolean> =>
    action.inside ? Promise.resolve(true) : turn.approve(name, action);
  switch (method) {
    case "item/commandExecution/requestApproval": {
      const ok = await allowed("command", describeCommand(params, options));
      return { decision: ok ? "accept" : "decline" };
    }
    case "item/fileChange/requestApproval": {
      const root = textOf(params["grantRoot"]);
      const paths = [...changedPaths(item(textOf(params["itemId"]))), ...(root === "" ? [] : [root])];
      return {
        decision: (await allowed("edit", describeChange(paths, textOf(params["reason"]) !== "", options)))
          ? "accept"
          : "decline",
      };
    }
    case "item/permissions/requestApproval": {
      const { files, network } = describePermissions(params);
      const wanted = recordOf(params["permissions"]);
      let filesOk = files.length > 0;
      for (const action of files) filesOk &&= await turn.approve("permissions", action);
      const networkOk = network !== null && (await turn.approve("permissions", network));
      return {
        permissions: {
          ...(filesOk ? { fileSystem: wanted["fileSystem"] } : {}),
          ...(networkOk ? { network: wanted["network"] } : {}),
        },
        scope: "turn",
      };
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
