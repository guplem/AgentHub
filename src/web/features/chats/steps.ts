// Says a step of the agent in plain words. The engines describe a step with a short English line of a
// fixed form, such as "Read memory/class.md" (`describeTool` and its siblings in `src/server/engine`).
// The page shows the plain words first, and the name of the file or the command as small text.
import type { messages } from "./messages.ts";
import { pathInFolder } from "./view.ts";

type Key = keyof (typeof messages)["en"];
type Area = "Memory" | "About" | "Skills" | "Results" | "Panel" | "File";

export interface StepWords {
  // Null shows the line as it is: an agent may say something that we do not know.
  readonly key: Extract<Key, `step${string}`> | null;
  readonly detail: string;
}

function areaOf(path: string): Area {
  const [first = "", ...more] = path.split(/[\\/]/);
  if (more.length === 0)
    return /^(?:agents|claude)\.md$/i.test(first) ? "About" : first === "index.html" ? "Panel" : "File";
  if (first === "memory" || first === "data") return "Memory";
  if (first === "exports") return "Results";
  if (first === "skills") return "Skills";
  // The folders where other apps keep the skills.
  return (first === ".agents" || first === ".claude") && more[0] === "skills" ? "Skills" : "File";
}

const plain: Readonly<Record<string, StepWords["key"]>> = {
  "Search the web": "stepWeb",
  "Use the internet": "stepOnline",
  "Make a picture": "stepPicture",
};

const forms = [
  { form: /^Run(?: a script)?: (.+)$/, key: "stepRun" },
  { form: /^Open (.+)$/, key: "stepOpen" },
  { form: /^Search for (.*)$/, key: "stepSearch" },
  { form: /^Use (.+)$/, key: "stepTool" },
] as const;

// `folder` is the agent's folder: some engines give the whole path of a file.
export function stepWords(summary: string, folder: string): StepWords {
  const only = plain[summary];
  if (only !== undefined) return { key: only, detail: "" };
  const file = /^(Read|Write to) (.+)$/.exec(summary);
  if (file !== null) {
    const [, verb, whole = ""] = file;
    const path = pathInFolder(folder, whole) ?? whole;
    return { key: `step${verb === "Read" ? "Read" : "Write"}${areaOf(path)}`, detail: path };
  }
  for (const { form, key } of forms) {
    const found = form.exec(summary);
    if (found !== null) return { key, detail: found[1] ?? "" };
  }
  // One word is the name of a tool that the agent uses for itself, such as a list of its tasks.
  if (/^\w+$/.test(summary)) return { key: "stepOwn", detail: "" };
  return { key: null, detail: summary };
}
