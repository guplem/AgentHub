import { describe, expect, test } from "bun:test";
import type { AgentLayout, AgentTemplateView } from "../../../../../src/shared/agents.ts";
import { ApiRequestError } from "../../../../../src/web/app/api.ts";
import {
  createNumber,
  errorKey,
  newFolderPreview,
  suggestedTemplate,
} from "../../../../../src/web/features/agents/create/logic.ts";
import {
  areaOfFolder,
  areasOf,
  crumbsOf,
  fileKind,
  filesPath,
  folderName,
  linkedPath,
  readFilesRoute,
  shownInArea,
  shownName,
  plainName,
  changeOf,
} from "../../../../../src/web/features/agents/files/logic.ts";
import { activityText } from "../../../../../src/web/features/agents/format.ts";
import { agentPath, readAgentsRoute } from "../../../../../src/web/features/agents/paths.ts";

const layout = (change: Partial<AgentLayout> = {}): AgentLayout => ({
  instructions: "agents",
  memory: "memory",
  exports: "exports",
  panel: true,
  skills: [],
  warnings: [],
  ...change,
});

describe("the addresses of the agents screens", () => {
  test.each([
    ["/", { kind: "list" }],
    ["/new", { kind: "create" }],
    ["/add", { kind: "add" }],
    ["/abc", { kind: "agent", id: "abc", tab: null, rest: "/" }],
    ["/abc/settings", { kind: "settings", id: "abc" }],
    ["/abc/files", { kind: "agent", id: "abc", tab: "files", rest: "/" }],
    ["/abc/files/in/exports/2026", { kind: "agent", id: "abc", tab: "files", rest: "/in/exports/2026" }],
    ["/a%2Fb", { kind: "agent", id: "a/b", tab: null, rest: "/" }],
    ["/%E0%A4%A", { kind: "unknown" }],
  ])("reads %p", (rest, route) => {
    expect(readAgentsRoute(rest)).toEqual(route as never);
  });

  test("builds the address of an agent and its tab", () => {
    expect(agentPath("a b")).toBe("/agents/a%20b");
    expect(agentPath("x", "files")).toBe("/agents/x/files");
  });
});

describe("the files tab", () => {
  test("names the parts of a standard folder and of an older one", () => {
    expect(areasOf(layout())).toEqual([
      { area: "about", path: "AGENTS.md", kind: "file" },
      { area: "memory", path: "memory", kind: "folder" },
      { area: "exports", path: "exports", kind: "folder" },
      { area: "panel", path: "index.html", kind: "file" },
    ]);
    expect(areasOf(layout({ memory: "datos", exports: "exportaciones" })).map((item) => item.path)).toContain(
      "exportaciones",
    );
    expect(areaOfFolder("exportaciones", layout({ exports: "exportaciones" }))).toBe("exports");
    expect(areasOf(layout({ instructions: "claude", memory: "data", exports: null, panel: false }))).toEqual([
      { area: "about", path: "CLAUDE.md", kind: "file" },
      { area: "memory", path: "data", kind: "folder" },
    ]);
  });

  test("leaves out of 'Other files' what has its own part", () => {
    const standard = layout();
    expect(
      ["AGENTS.md", "CLAUDE.md", "skills", "memory", "exports", "index.html"].map((name) =>
        shownInArea(name, standard),
      ),
    ).toEqual([true, true, true, true, true, true]);
    expect(shownInArea("data", standard)).toBe(false);
    expect(shownInArea("notes.md", standard)).toBe(false);
    expect(shownInArea("index.html", layout({ panel: false }))).toBe(false);
  });

  test("gives each file a plain kind", () => {
    expect(fileKind({ name: "Term 2 marks.xlsx", kind: "file", type: "other" })).toBe("sheet");
    expect(fileKind({ name: "a.csv", kind: "file", type: "text" })).toBe("sheet");
    expect(fileKind({ name: "a.md", kind: "file", type: "markdown" })).toBe("document");
    expect(fileKind({ name: "a.pdf", kind: "file", type: "pdf" })).toBe("pdf");
    expect(fileKind({ name: "x", kind: "folder", type: "other" })).toBe("folder");
  });

  test("reads and builds its addresses, with spaces and accents", () => {
    const path = "exports/Menú de la semana.md";
    const address = filesPath({ id: "r1" }, { kind: "file", path });
    expect(address).toBe("/agents/r1/files/view/exports/Men%C3%BA%20de%20la%20semana.md");
    expect(readFilesRoute(address.slice("/agents/r1/files".length))).toEqual({ kind: "file", path });
    expect(readFilesRoute("/in/memory")).toEqual({ kind: "folder", path: "memory" });
    expect(readFilesRoute("/")).toEqual({ kind: "overview" });
    expect(readFilesRoute("/view/")).toEqual({ kind: "overview" });
    expect(readFilesRoute("/view/%E0%A4%A")).toEqual({ kind: "overview" });
  });

  test("follows a relative link of a Markdown file, but never out of the folder", () => {
    expect(linkedPath("exports/plan.md", "../memory/notes.md")).toBe("memory/notes.md");
    expect(linkedPath("exports/plan.md", "week%201.md#day")).toBe("exports/week 1.md");
    expect(linkedPath("AGENTS.md", "skills/a/SKILL.md")).toBe("skills/a/SKILL.md");
    expect(linkedPath("AGENTS.md", "../secret.md")).toBeNull();
    expect(linkedPath("a.md", "/etc/passwd")).toBeNull();
    expect(linkedPath("a.md", "javascript:alert(1)")).toBeNull();
    expect(linkedPath("a.md", "#top")).toBeNull();
  });
});

describe("creating an agent", () => {
  test("shows the folder that the server will make", () => {
    expect(newFolderPreview("/home/ana/Documents/Agents", "Class: 4B?")).toBe(
      "/home/ana/Documents/Agents/Class 4B",
    );
    expect(newFolderPreview("C:\\Users\\Ana\\Documents\\Agents\\", " .Recipes. ")).toBe(
      "C:\\Users\\Ana\\Documents\\Agents\\Recipes",
    );
    expect(newFolderPreview("/x", "")).toBe("/x/…");
  });

  test("names the reason of a refusal, or a general one", () => {
    expect(errorKey(new ApiRequestError(409, "name-taken"))).toBe("error-name-taken");
    expect(errorKey(new ApiRequestError(500, "boom"))).toBe("error-other");
    expect(errorKey(new Error("offline"))).toBe("error-other");
  });
});

describe("words for times and sizes", () => {
  const now = new Date(2026, 11, 21, 18, 0);
  const words = { today: "Today", yesterday: "Yesterday" };
  test("says today with the time, yesterday, the weekday, then the date", () => {
    expect(activityText(new Date(2026, 11, 21, 8, 10).toISOString(), now, "en", words)).toBe(
      "Today, 8:10 AM",
    );
    expect(activityText(new Date(2026, 11, 20, 8, 10).toISOString(), now, "en", words)).toBe("Yesterday");
    expect(activityText(new Date(2026, 11, 17, 8, 10).toISOString(), now, "en", words)).toBe("Thursday");
    expect(activityText(new Date(2026, 11, 17, 8, 10).toISOString(), now, "es", words)).toBe("Jueves");
    expect(activityText(new Date(2026, 10, 3).toISOString(), now, "en", words)).toBe("Nov 3");
    expect(activityText(new Date(2025, 10, 3).toISOString(), now, "es", words)).toBe("3 nov 2025");
    expect(activityText("not a time", now, "en", words)).toBe("");
  });
});

test("a note shows without its technical name, and other files keep theirs", () => {
  expect(plainName("class-notes.md")).toBe("Class notes");
  expect(plainName("lessons.json")).toBe("Lessons");
  expect(plainName("Term 2 marks.xlsx")).toBe("Term 2 marks.xlsx");
  expect(plainName(".md")).toBe(".md");
});

test("suggests the first ready-made agent that the person does not have, and else nothing", () => {
  const view = (id: string, have: boolean): AgentTemplateView => ({
    id,
    have,
    icon: "bot",
    color: "teal",
    card: { en: { name: id, text: "" }, es: { name: id, text: "" }, ca: { name: id, text: "" } },
  });
  expect(suggestedTemplate([view("a", true), view("b", false), view("c", false)])?.id).toBe("b");
  expect(suggestedTemplate([view("a", true)])).toBeNull();
  expect(suggestedTemplate([])).toBeNull();
});

test("the steps to create an agent: an idea goes straight to the name, own words come first", () => {
  expect([createNumber.ideas, createNumber.own, createNumber.name, createNumber.place]).toEqual([1, 1, 2, 3]);
});

test("a file has one plain name everywhere, and a skill has the name of its button", () => {
  const skills = [
    { name: "correct-exam", description: "", path: "skills/correct-exam/SKILL.md" },
    { name: "new-pattern", description: "", path: ".claude/commands/new-pattern.md" },
  ] as unknown as AgentLayout["skills"];
  const at = layout({ skills });
  expect(shownName("AGENTS.md", at)).toEqual({ t: "about" });
  expect(shownName("skills/correct-exam/SKILL.md", at)).toEqual({ name: "Correct exam" });
  expect(shownName(".claude/commands/new-pattern.md", at)).toEqual({ name: "New pattern" });
  // A skill that the agent has just made is not in the list yet, and the chat has no list.
  expect(shownName("skills/new-one/SKILL.md", at)).toEqual({ name: "New one" });
  expect(shownName("CLAUDE.md", null)).toEqual({ t: "about" });
  expect(shownName("exports/rome-quiz.md", at)).toEqual({ name: "Rome quiz" });
  expect(folderName("exports", at)).toEqual({ t: "exports" });
  expect(folderName("skills/correct-exam", at)).toEqual({ name: "Correct exam" });
  expect(folderName("exports/2026-plans", at)).toEqual({ name: "2026-plans" });
});

test("the way to a file names its folders, and never the folders of another app", () => {
  const skills = [
    { name: "a", description: "", path: "skills/a/SKILL.md" },
    { name: "b", description: "", path: ".claude/commands/b.md" },
  ] as unknown as AgentLayout["skills"];
  const at = layout({ skills });
  expect(crumbsOf("exports/2026/plan.md", at)).toEqual([
    { shown: { t: "exports" }, path: "exports" },
    { shown: { name: "2026" }, path: "exports/2026" },
  ]);
  expect(crumbsOf("skills/a/SKILL.md", at)).toEqual([{ shown: { t: "skills" }, path: null }]);
  expect(crumbsOf(".claude/commands/b.md", at)).toEqual([{ shown: { t: "skills" }, path: null }]);
  expect(crumbsOf("notes.md", at)).toEqual([]);
});

test("the parts of an agent can change through a chat, and its results cannot", () => {
  const layout: AgentLayout = {
    instructions: "agents",
    memory: "data",
    exports: "exports",
    panel: true,
    warnings: [],
    skills: [
      { name: "correct-exam", description: "", path: "skills/correct-exam/SKILL.md", place: "skills" },
    ],
  };
  expect(changeOf("AGENTS.md", layout)).toEqual({ part: "about" });
  expect(changeOf("index.html", layout)).toEqual({ part: "panel" });
  expect(changeOf("data", layout)).toEqual({ part: "memory" });
  expect(changeOf("data/class.md", layout)).toEqual({ part: "memory" });
  expect(changeOf("skills/correct-exam/SKILL.md", layout)).toEqual({ part: "skills", name: "Correct exam" });
  for (const path of ["exports/a.pdf", "database.md", "index.html/x"])
    expect(changeOf(path, layout)).toBeNull();
});
