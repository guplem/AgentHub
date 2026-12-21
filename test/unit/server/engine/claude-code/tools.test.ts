import { expect, test } from "bun:test";
import { describeTool } from "../../../../../src/server/engine/claude-code/tools.ts";

const folder = "/home/ana/agents/class";

test("file tools inside the folder run; outside they ask with their kind", () => {
  expect(describeTool("Write", { file_path: `${folder}/exports/a.pdf` }, folder, "linux").inside).toBe(true);
  expect(describeTool("Edit", { file_path: "/etc/hosts" }, folder, "linux")).toMatchObject({
    inside: false,
    kind: "write-outside",
  });
  expect(describeTool("Read", { file_path: "/home/ana/secret.txt" }, folder, "linux")).toMatchObject({
    inside: false,
    kind: "read-outside",
    summary: "Read /home/ana/secret.txt",
  });
  expect(describeTool("Grep", { pattern: "exam" }, folder, "linux").inside).toBe(true);
});

test("commands, the web and unknown tools", () => {
  expect(describeTool("Bash", { command: "ls memory" }, folder, "linux").inside).toBe(true);
  expect(describeTool("Bash", { command: "cat /etc/passwd" }, folder, "linux")).toMatchObject({
    inside: false,
    kind: "run-command",
  });
  expect(describeTool("WebFetch", { url: "https://example.com" }, folder, "linux")).toMatchObject({
    inside: false,
    kind: "network",
  });
  expect(describeTool("mcp__mail__send", {}, folder, "linux")).toMatchObject({
    inside: false,
    kind: "other",
  });
  expect(describeTool("TodoWrite", {}, folder, "linux").inside).toBe(true);
});

test("a write to the program's own settings in the folder asks", () => {
  expect(
    describeTool("Write", { file_path: `${folder}/.claude/settings.local.json` }, folder, "linux").inside,
  ).toBe(false);
  expect(describeTool("Write", { file_path: ".claude/settings.json" }, folder, "linux").inside).toBe(false);
  expect(describeTool("Write", { file_path: `${folder}/.claudeignore` }, folder, "linux").inside).toBe(true);
});

test("a relative write in the folder is inside", () => {
  expect(describeTool("Write", { file_path: "memory/notes.md" }, folder, "linux").inside).toBe(true);
});
