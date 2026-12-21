// The Pi extensions that Agent Hub writes to disk and loads with `pi --mode rpc -e <file>`. Pi has
// no permission questions, so the approval extension asks Agent Hub before each tool call, and the
// policy stays in the adapter. The single executable has no source files on disk, so each
// extension is kept as text. Adapted from Eva (guplem/eva, MIT).
import loginSource from "./login-command.ts" with { type: "text" };
import questionSource from "./question-tool.ts" with { type: "text" };

// Each tool call sends one `confirm` dialog with this title and a JSON message of
// `{ toolName, toolCallId, input }`. A `false` blocks the tool, and the model reads the reason.
export const approvalTitle = "agenthub-approval";

export const approvalExtension = `export default function agenthubApproval(pi) {
  pi.on("tool_call", async (event, context) => {
    if (!context.hasUI) return { block: true, reason: "No one is there to allow this action." };
    const request = JSON.stringify({ toolName: event.toolName, toolCallId: event.toolCallId, input: event.input });
    const allowed = await context.ui.confirm("${approvalTitle}", request, { signal: context.signal });
    return allowed ? undefined : { block: true, reason: "The person did not allow this action." };
  });
}
`;

// The AskUserQuestion tool. Its dialog is an `editor` with this title and the questions as JSON.
// `question-tool.ts` holds the same title; a test keeps them equal.
export const questionTitle = "agenthub-questions";
// TypeScript types a `.ts` import as the module. Bun gives its text.
export const questionExtension = questionSource as unknown as string;

// The login command: `/agenthub-login list`, `login <provider> <oauth|api_key>`, `logout <provider>`.
// `login-command.ts` holds the same names; a test keeps them equal.
export const loginCommandName = "agenthub-login";
export const loginRecordPrefix = "agenthub-login:";
export const loginExtension = loginSource as unknown as string;
