import { expect, test } from "bun:test";
import { describeTool } from "../../../../../src/server/engine/claude-code/tools.ts";
import { askLine, stepWords } from "../../../../../src/web/features/chats/steps.ts";

const folder = "/home/ana/Agents/Class";
const said = (name: string, input: Record<string, unknown>): string =>
  describeTool(name, input, folder, "linux").summary;

test("a step says in plain words what the agent touches", () => {
  const read = (path: string): unknown =>
    stepWords(said("Read", { file_path: `${folder}/${path}` }), folder).key;
  expect(read("memory/class.md")).toBe("stepReadMemory");
  expect(read("AGENTS.md")).toBe("stepReadAbout");
  expect(read("skills/exam/SKILL.md")).toBe("stepReadSkills");
  expect(read("photos/a.png")).toBe("stepReadFile");
  expect(stepWords(said("Write", { file_path: `${folder}/exports/Rome.pdf` }), folder)).toEqual({
    key: "stepWriteResults",
    detail: "exports/Rome.pdf",
  });
  expect(stepWords("Read data\\notes.md", folder).key).toBe("stepReadMemory");
});

test("a command, a page and a search keep their detail as small text", () => {
  expect(stepWords(said("Bash", { command: "python make.py" }), folder)).toEqual({
    key: "stepRun",
    detail: "python make.py",
  });
  expect(stepWords(said("WebFetch", { url: "https://example.com" }), folder).key).toBe("stepOpen");
  expect(stepWords("Search the web", folder)).toEqual({ key: "stepWeb", detail: "" });
});

test("a tool that the agent uses for itself has plain words", () => {
  expect(stepWords(said("TodoWrite", {}), folder)).toEqual({ key: "stepOwn", detail: "" });
});

test("a path keeps every sign in its name, and loses the agent's folder on Windows too", () => {
  expect(stepWords(`Read ${folder}/exports/Unit #3 50%.pdf`, folder).detail).toBe("exports/Unit #3 50%.pdf");
  expect(stepWords("Read c:\\Agents\\Class\\memory\\a.md", "C:\\Agents\\Class")).toEqual({
    key: "stepReadMemory",
    detail: "memory\\a.md",
  });
});

test("a search is not called a page", () => {
  expect(stepWords("Open roman empire for kids", folder).key).toBe("stepWeb");
  expect(stepWords("Open example.com", folder).key).toBe("stepOpen");
});

test("a question always names what the person allows", () => {
  const say = (key: string): string => key;
  expect(askLine("Run: rm a.txt", folder, say)).toBe("stepRun: rm a.txt");
  expect(askLine("generate_image", folder, say)).toBe("generate_image");
  expect(askLine("Skill", folder, say)).toBe("Skill");
});

test("a line that we do not know shows as it is", () => {
  expect(stepWords("Do something new", folder)).toEqual({
    key: null,
    detail: "Do something new",
  });
});

test("knows the memory and the results by their Spanish and Catalan names", () => {
  expect(stepWords("Read datos/temas.md", "/agent").key).toBe(
    stepWords("Read memory/temas.md", "/agent").key,
  );
  expect(stepWords("Read exportacions/a.md", "/agent").key).toBe(
    stepWords("Read exports/a.md", "/agent").key,
  );
});
