import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeNewAgent } from "../../../../../src/server/features/agents/create.ts";
import { readLayout } from "../../../../../src/server/features/agents/folder.ts";
import { syncAgentFolder } from "../../../../../src/server/features/agents/sync.ts";
import {
  templateFiles,
  templateOf,
  templateViews,
  templates,
} from "../../../../../src/server/features/agents/templates/index.ts";
import { agentLanguages } from "../../../../../src/shared/agents.ts";

let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agenthub-templates-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const assistant = templateOf("personal-assistant")!;
const cases = templates.flatMap((template) => agentLanguages.map((language) => ({ template, language })));

describe.each(cases)("the files of $template.id in $language", ({ template, language }) => {
  const files = templateFiles(template, { name: "Nora", language });
  const text = (path: string): string => files[path] ?? "";

  test("make a standard agent folder with a panel, a memory and skills", async () => {
    const folder = join(root, "Nora");
    expect(await writeNewAgent(folder, files)).toEqual({ ok: true });
    await syncAgentFolder(folder);
    const layout = await readLayout(folder);
    expect(layout).toMatchObject({
      instructions: "agents",
      memory: "memory",
      exports: "exports",
      panel: true,
    });
    expect(layout.warnings).toEqual([]);
    expect(layout.skills.length).toBeGreaterThanOrEqual(2);
    const instructions = await readFile(join(folder, "AGENTS.md"), "utf8");
    for (const skill of layout.skills) {
      expect(skill.description).not.toBe("");
      expect(skill.path).toBe(`skills/${skill.name}/SKILL.md`);
      expect(instructions).toContain(`\`${skill.path}\``);
    }
  });

  test("tell the agent which file its panel is", () => {
    expect(text("AGENTS.md")).toContain("`index.html`");
  });

  test("leave no blank to fill", () => {
    for (const [path, content] of Object.entries(files))
      expect([path, content.match(/\{\{\w+\}\}/g)]).toEqual([path, null]);
    expect(text("AGENTS.md")).toStartWith("# Nora\n");
    expect(text("CLAUDE.md")).toBe("@AGENTS.md\n");
    expect(text("index.html")).toContain(`<html lang="${language}">`);
  });

  test("name only files and skills that exist", () => {
    for (const [path, content] of Object.entries(files)) {
      for (const [, named = ""] of content.matchAll(/`(memory\/[a-z-]+\.(?:md|json))`/g)) {
        // The rules of the panel give `memory/progress.json` as an example.
        if (named !== "memory/progress.json")
          expect(`${path} names ${named}: ${String(named in files)}`).toEndWith("true");
      }
    }
  });
});

test("every language has the same number of files, and the same sections", () => {
  for (const template of templates) {
    const shapes = agentLanguages.map((language) => {
      const files = templateFiles(template, { name: "x", language });
      return [Object.keys(files).length, (files["AGENTS.md"] ?? "").match(/^#+ /gm)?.length];
    });
    expect(new Set(shapes.map((shape) => JSON.stringify(shape))).size).toBe(1);
  }
});

test("a name cannot open a blank of the template", () => {
  const files = templateFiles(assistant, { name: "{{panel}} $& <b>", language: "en" });
  expect(files["AGENTS.md"]).toStartWith("# {{panel}} $& <b>\n");
});

test("a template that is not there is null", () => {
  expect(templateOf("personal-assistant")?.id).toBe("personal-assistant");
  expect(templateOf("nothing")).toBeNull();
});

describe("knows whether the person already has one", () => {
  const agentIn = async (
    name: string,
    file: string | null,
    content = "",
  ): Promise<{ name: string; folder: string }> => {
    const folder = join(root, name);
    await mkdir(folder, { recursive: true });
    if (file !== null) await writeFile(join(folder, file), content);
    return { name, folder };
  };
  const have = async (agents: readonly { name: string; folder: string }[]): Promise<boolean | undefined> =>
    (await templateViews(agents)).find((view) => view.id === "personal-assistant")?.have;

  test("nobody has one at the start, or with other agents", async () => {
    expect(await have([])).toBe(false);
    expect(await have([await agentIn("Gym", "AGENTS.md", "# Gym\n\nI plan the week.")])).toBe(false);
    expect(await have([{ name: "Gone", folder: join(root, "gone") }])).toBe(false);
  });

  test.each([...agentLanguages])(
    "one made from the template counts under any name (%s)",
    async (language) => {
      const folder = join(root, "Nora");
      await writeNewAgent(folder, templateFiles(assistant, { name: "Nora", language }));
      expect(await have([{ name: "Nora", folder }])).toBe(true);
      // Also after the agent wrote its first section again.
      const text = await readFile(join(folder, "AGENTS.md"), "utf8");
      await writeFile(
        join(folder, "AGENTS.md"),
        text.replaceAll(/personal assistant|asistente personal|assistent personal/gi, "helper"),
      );
      expect(await have([{ name: "Nora", folder }])).toBe(true);
    },
  );

  test("a folder that calls itself a personal assistant counts, also in CLAUDE.md or by its name", async () => {
    expect(await have([await agentIn("a", "CLAUDE.md", "Eres mi asistente personal.")])).toBe(true);
    expect(await have([await agentIn("b", "AGENTS.md", "# Max\n\nYou are my Personal Assistant.")])).toBe(
      true,
    );
    expect(await have([await agentIn("Assistent personal", null)])).toBe(true);
  });
});

test("a folder that holds something stays as it is", async () => {
  await writeFile(join(root, "mine.txt"), "keep");
  const files = templateFiles(assistant, { name: "x", language: "en" });
  expect(await writeNewAgent(root, files)).toEqual({ ok: false, reason: "folder-not-empty" });
  expect(await readdir(root)).toEqual(["mine.txt"]);
});
