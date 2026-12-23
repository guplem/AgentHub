// Says a step of the agent in plain words. The engines describe a step with a short English line of a
// fixed form, such as "Read memory/class.md" (`describeTool` and its siblings in `src/server/engine`).
// The page shows the plain words first, and the name of the file or the command as small text.
import { onMac } from "../../app/folders/friendly-path.ts";
import { memoryFolders, resultFolders } from "../../../shared/agents.ts";
import type { stepMessages } from "./steps-messages.ts";

type Key = keyof (typeof stepMessages)["en"];
type Area = "Memory" | "About" | "Skills" | "Results" | "Panel" | "File";

export interface StepWords {
  // Null shows the line as it is: an agent may say something that we do not know.
  readonly key: Key | null;
  readonly detail: string;
}

function areaOf(path: string): Area {
  const [first = "", ...more] = path.split(/[\\/]/);
  if (more.length === 0)
    return /^(?:agents|claude)\.md$/i.test(first) ? "About" : first === "index.html" ? "Panel" : "File";
  if (memoryFolders.some((name) => name === first)) return "Memory";
  if (resultFolders.some((name) => name === first)) return "Results";
  if (first === "skills") return "Skills";
  // The folders where other apps keep the skills.
  return (first === ".agents" || first === ".claude") && more[0] === "skills" ? "Skills" : "File";
}

// The path from the agent's folder when the file is inside. Some engines give the whole path.
function fromFolder(folder: string, path: string): string {
  const slashes = (value: string): string => value.replaceAll("\\", "/");
  const windows = /^[a-z]:/i.test(folder);
  const key = (value: string): string =>
    windows ? slashes(value).toLowerCase() : onMac(folder) ? value.toLowerCase() : value;
  const root = `${folder.replace(/[\\/]+$/, "")}/`;
  return key(path).startsWith(key(root)) ? path.slice(root.length) : path;
}

// Tools that touch only the conversation, such as a list of tasks. Their names mean nothing to a person.
const own = /^(?:TodoWrite|Task\w*|Agent|ToolSearch|\w+PlanMode|Skill|SlashCommand|AskUserQuestion)$/;

const forms = [
  { form: own, key: "stepOwn" },
  { form: /^Search the web$/, key: "stepWeb" },
  { form: /^Use the internet$/, key: "stepOnline" },
  { form: /^Make a picture$/, key: "stepPicture" },
  { form: /^Look after its helpers$/, key: "stepHelpers" },
  { form: /^Look after a command that still runs$/, key: "stepWatch" },
  { form: /^(?:Start|Prepare) a helper(?:: (.+))?$/, key: "stepHelper" },
  { form: /^Run(?: a script)?(?:: (.+))?$/, key: "stepRun" },
  // An address has no spaces and a dot. Anything else is what the agent searches for.
  { form: /^Open (\S+[.:]\S+)$/, key: "stepOpen" },
  { form: /^Open (.+)$/, key: "stepWeb" },
  { form: /^Search for (.*)$/, key: "stepSearch" },
  { form: /^Use (.+)$/, key: "stepTool" },
] as const;

export function stepWords(summary: string, folder: string): StepWords {
  const file = /^(Read|Write to) (.+)$/.exec(summary);
  if (file !== null) {
    const path = fromFolder(folder, file[2] ?? "");
    return { key: `step${file[1] === "Read" ? "Read" : "Write"}${areaOf(path)}`, detail: path };
  }
  for (const { form, key } of forms) {
    const found = form.exec(summary);
    if (found !== null) return { key, detail: found[1] ?? "" };
  }
  return { key: null, detail: summary };
}

// The same in one line, for a question to the person. It always names the file, the command or the
// address: the person must see what they allow.
export function askLine(summary: string, folder: string, say: (key: Key) => string): string {
  const { key, detail } = stepWords(summary, folder);
  if (key === null || key === "stepOwn") return summary;
  return detail === "" ? say(key) : `${say(key)}: ${detail}`;
}
