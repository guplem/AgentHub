import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { listSkills, readLayout } from "../../../../../src/server/features/agents/folder.ts";
import {
  agentsFileText,
  folderNameFor,
  newAgentFiles,
  writeNewAgent,
} from "../../../../../src/server/features/agents/create.ts";
import { syncAgentFolder } from "../../../../../src/server/features/agents/sync.ts";
import { isPointer } from "../../../../../src/server/features/agents/skill-text.ts";

let root = "";
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agenthub-folder-"));
});
afterEach(async () => {
  await chmod(root, 0o755).catch(() => undefined);
  await rm(root, { recursive: true, force: true });
});

async function put(files: Record<string, string>): Promise<void> {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
}

const skillMd = (name: string, description: string): string =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n1. Do it.\n`;

describe("readLayout", () => {
  test("reads the standard layout", async () => {
    await put({
      "AGENTS.md": "# A\n",
      "CLAUDE.md": "@AGENTS.md\n",
      "memory/notes.md": "x",
      "exports/a.md": "x",
      "index.html": "<p>hi</p>",
      "skills/plan-week/SKILL.md": skillMd("plan-week", "Plans the week."),
    });
    expect(await readLayout(root)).toEqual({
      instructions: "agents",
      memory: "memory",
      exports: "exports",
      panel: true,
      skills: [
        {
          name: "plan-week",
          description: "Plans the week.",
          path: "skills/plan-week/SKILL.md",
          place: "skills",
        },
      ],
      warnings: [],
    });
  });

  test("reads the older layout: only CLAUDE.md, data/ and skills of the vendors", async () => {
    await put({
      "CLAUDE.md": "# Job search\n",
      "data/applications.md": "x",
      ".agents/skills/menu/SKILL.md": skillMd("menu", "Makes the menu."),
      ".claude/skills/list/SKILL.md": skillMd("list", "Makes a list."),
      ".claude/commands/tailor cv.md": "---\ndescription: Tailors the CV.\n---\nSteps",
      ".claude/commands/cover-letter.md": "# Write a cover letter\n",
      ".claude/commands/notes.txt": "not a command",
    });
    const layout = await readLayout(root);
    expect(layout).toMatchObject({
      instructions: "claude",
      memory: "data",
      exports: null,
      panel: false,
      warnings: [],
    });
    expect(layout.skills.map((skill) => [skill.name, skill.place, skill.description])).toEqual([
      ["menu", "agents", "Makes the menu."],
      ["list", "claude", "Makes a list."],
      ["cover-letter", "commands", "Write a cover letter"],
      ["tailor cv", "commands", "Tailors the CV."],
    ]);
  });

  test("knows the memory and the results by their Spanish and Catalan names", async () => {
    await put({ "AGENTS.md": "# A\n", "datos/notas.md": "x", "exportaciones/a.md": "x" });
    expect(await readLayout(root)).toMatchObject({ memory: "datos", exports: "exportaciones" });
    await put({ "memory/notes.md": "x" });
    expect((await readLayout(root)).memory).toBe("memory");
  });

  test("warns about a folder with no AGENTS.md and no CLAUDE.md, and about a missing folder", async () => {
    await put({ "notes.md": "x" });
    expect((await readLayout(root)).warnings).toEqual(["no-instructions"]);
    expect((await readLayout(join(root, "gone"))).warnings).toEqual(["missing-folder"]);
  });

  test("lists a skill once, from skills/ first, and skips the pointers", async () => {
    await put({
      "skills/a/SKILL.md": skillMd("a", "From skills."),
      ".claude/skills/a/SKILL.md": skillMd("a", "Real."),
    });
    await syncAgentFolder(root);
    expect(await listSkills(root)).toEqual([
      { name: "a", description: "From skills.", path: "skills/a/SKILL.md", place: "skills" },
    ]);
  });
});

describe("syncAgentFolder", () => {
  test("writes a pointer in .agents/skills and .claude/skills for each skill of skills/", async () => {
    await put({ "skills/plan-week/SKILL.md": skillMd("plan-week", "Plans the week.") });
    await syncAgentFolder(root);
    for (const base of [".agents/skills", ".claude/skills"]) {
      const text = await readFile(join(root, base, "plan-week", "SKILL.md"), "utf8");
      expect(isPointer(text)).toBe(true);
      expect(text).toContain('name: "plan-week"');
      expect(text).toContain('description: "Plans the week."');
      expect(text).toContain("`skills/plan-week/SKILL.md`");
    }
  });

  test("never overwrites a real skill that lives where a pointer would go", async () => {
    const real = skillMd("plan-week", "My own version.");
    await put({
      "skills/plan-week/SKILL.md": skillMd("plan-week", "Plans."),
      ".claude/skills/plan-week/SKILL.md": real,
    });
    await syncAgentFolder(root);
    expect(await readFile(join(root, ".claude/skills/plan-week/SKILL.md"), "utf8")).toBe(real);
  });

  test("updates a pointer when the description changes, and removes it when the skill goes", async () => {
    await put({ "skills/a/SKILL.md": skillMd("a", "Old.") });
    await syncAgentFolder(root);
    await put({ "skills/a/SKILL.md": skillMd("a", "New.") });
    await syncAgentFolder(root);
    expect(await readFile(join(root, ".agents/skills/a/SKILL.md"), "utf8")).toContain("New.");
    await rm(join(root, "skills/a"), { recursive: true });
    await syncAgentFolder(root);
    expect(await readdir(join(root, ".agents/skills"))).toEqual([]);
  });

  test("keeps the skills block of AGENTS.md in step without touching the rest", async () => {
    const text = agentsFileText({ name: "Gym", purpose: "Track my routines.", language: "en" });
    await put({ "AGENTS.md": text, "skills/plan-week/SKILL.md": skillMd("plan-week", "Plans the week.") });
    await syncAgentFolder(root);
    const after = await readFile(join(root, "AGENTS.md"), "utf8");
    expect(after).toContain("- **plan-week**: Plans the week. (`skills/plan-week/SKILL.md`)");
    expect(after.replace(/<!-- agenthub:skills:start -->[\s\S]*<!-- agenthub:skills:end -->/, "")).toBe(
      text.replace(/<!-- agenthub:skills:start -->[\s\S]*<!-- agenthub:skills:end -->/, ""),
    );
  });

  test("leaves a folder with only CLAUDE.md as it is", async () => {
    await put({ "CLAUDE.md": "# Job\n", ".claude/commands/a.md": "# A\n" });
    await syncAgentFolder(root);
    expect((await readdir(root)).sort()).toEqual([".claude", "CLAUDE.md"]);
    expect(await readdir(join(root, ".claude"))).toEqual(["commands"]);
  });

  test("never deletes a pointer whose skill folder changed only its letter case", async () => {
    await put({ "skills/invoice/SKILL.md": skillMd("invoice", "Makes one.") });
    await syncAgentFolder(root);
    await rm(join(root, "skills"), { recursive: true });
    await put({ "skills/Invoice/SKILL.md": skillMd("Invoice", "Makes one.") });
    await syncAgentFolder(root);
    expect(await readdir(join(root, ".claude/skills"))).toContain("invoice");
  });

  test("skips silently when a pointer folder cannot be made", async () => {
    await put({ "skills/a/SKILL.md": skillMd("a", "A."), ".claude/skills": "a file in the way" });
    expect((await syncAgentFolder(root)).map((skill) => skill.name)).toEqual(["a"]);
    expect(await readFile(join(root, ".claude/skills"), "utf8")).toBe("a file in the way");
    expect(isPointer(await readFile(join(root, ".agents/skills/a/SKILL.md"), "utf8"))).toBe(true);
  });

  test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "skips silently when the folder cannot be written",
    async () => {
      await put({ "skills/a/SKILL.md": skillMd("a", "A."), "AGENTS.md": "# A\n" });
      await chmod(root, 0o555);
      await chmod(join(root, "AGENTS.md"), 0o444);
      expect((await syncAgentFolder(root)).map((skill) => skill.name)).toEqual(["a"]);
    },
  );
});

describe("a new agent", () => {
  test("gets the standard layout", async () => {
    const folder = join(root, "Gym routines");
    expect(
      await writeNewAgent(
        folder,
        newAgentFiles({ name: "Gym routines", purpose: "Track my lifts.", language: "es" }),
      ),
    ).toEqual({
      ok: true,
    });
    expect((await readdir(folder)).sort()).toEqual(["AGENTS.md", "CLAUDE.md", "exports", "memory", "skills"]);
    expect(await readFile(join(folder, "CLAUDE.md"), "utf8")).toBe("@AGENTS.md\n");
    const agents = await readFile(join(folder, "AGENTS.md"), "utf8");
    expect(agents).toStartWith("# Gym routines\n");
    expect(agents).toContain("Track my lifts.");
    expect(agents).toContain("## Mis procedimientos");
    expect(agents).toContain("<!-- agenthub:skills:start -->");
  });

  test("writes a name with $ signs as it is", async () => {
    expect(agentsFileText({ name: "Savings $& costs", purpose: "", language: "en" })).toContain(
      "I am Savings $& costs,",
    );
  });

  test.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "leaves nothing behind when it cannot finish",
    async () => {
      await mkdir(join(root, "Locked"));
      await chmod(join(root, "Locked"), 0o555);
      expect(
        await writeNewAgent(join(root, "Locked"), newAgentFiles({ name: "L", purpose: "", language: "en" })),
      ).toEqual({
        ok: false,
        reason: "cannot-write",
      });
      expect(await readdir(join(root, "Locked"))).toEqual([]);
    },
  );

  test("never writes into a folder that holds something", async () => {
    await put({ "Mine/notes.md": "keep" });
    expect(
      await writeNewAgent(join(root, "Mine"), newAgentFiles({ name: "Mine", purpose: "", language: "en" })),
    ).toEqual({
      ok: false,
      reason: "folder-not-empty",
    });
    expect(await readdir(join(root, "Mine"))).toEqual(["notes.md"]);
    await put({ Notes: "a file" });
    expect(
      await writeNewAgent(join(root, "Notes"), newAgentFiles({ name: "Notes", purpose: "", language: "en" })),
    ).toEqual({
      ok: false,
      reason: "folder-not-empty",
    });
  });

  test("folderNameFor keeps spaces and accents and drops what Windows refuses", () => {
    expect(folderNameFor("Clases de 4.º B")).toBe("Clases de 4.º B");
    expect(folderNameFor('  Notes: "big"/small?  ')).toBe("Notes big small");
    expect(folderNameFor("Ends with dots...")).toBe("Ends with dots");
    expect(folderNameFor("CON")).toBe("CON agent");
    expect(folderNameFor("Aux. notes")).toBe("Aux agent. notes");
    expect(folderNameFor(".Recipes")).toBe("Recipes");
    expect(folderNameFor("///")).toBe("Agent");
  });
});

test("an AGENTS.md in the encoding of an older program is never rewritten", async () => {
  await put({ "skills/plan/SKILL.md": skillMd("plan", "Plans.") });
  for (const encoding of ["latin1", "utf16le"] as const) {
    const bytes = Buffer.from("Soy la clase de 3º, año\n", encoding);
    // A file of UTF-16 starts with this mark.
    const file = encoding === "latin1" ? bytes : Buffer.concat([Buffer.from([0xff, 0xfe]), bytes]);
    await writeFile(join(root, "AGENTS.md"), file);
    await syncAgentFolder(root);
    expect(await readFile(join(root, "AGENTS.md"))).toEqual(file);
  }
});
