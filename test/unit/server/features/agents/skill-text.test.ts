import { describe, expect, test } from "bun:test";
import type { Skill } from "../../../../../src/shared/agents.ts";
import {
  firstLine,
  isPointer,
  pointerText,
  readSkillHead,
  skillsBlock,
  withSkillsBlock,
} from "../../../../../src/server/features/agents/skill-text.ts";

const skill = (name: string, description = "Does a thing."): Skill => ({
  name,
  description,
  path: `skills/${name}/SKILL.md`,
  place: "skills",
});

describe("readSkillHead", () => {
  test("reads the name and description of the front matter", () => {
    const text = "---\nname: plan-week\ndescription: 'Plans the week: three days.'\n---\n\n# Steps\n";
    expect(readSkillHead(text)).toEqual({ name: "plan-week", description: "Plans the week: three days." });
  });

  test("joins a folded description and reads Windows line ends and a byte order mark", () => {
    const text = '\uFEFF---\r\nname: "x"\r\ndescription: >-\r\n  First part\r\n  second part\r\n---\r\n';
    expect(readSkillHead(text)).toEqual({ name: "x", description: "First part second part" });
  });

  test("gives nulls for a file with no front matter", () => {
    expect(readSkillHead("# Just a title\n")).toEqual({ name: null, description: null });
  });
});

test("firstLine skips the front matter and the heading marks", () => {
  expect(firstLine("---\nname: a\n---\n\n## Write a cover letter\nmore")).toBe("Write a cover letter");
  expect(firstLine("\n\n")).toBe("");
});

describe("pointers", () => {
  test("a pointer keeps the name and description and points at skills/<folder>/SKILL.md", () => {
    const text = pointerText("Plan: week", "Plans\nthe week.", "plan-week");
    expect(readSkillHead(text)).toEqual({ name: "Plan: week", description: "Plans the week." });
    expect(text).toContain("`skills/plan-week/SKILL.md`");
    expect(isPointer(text)).toBe(true);
  });

  test("a real skill is not a pointer", () => {
    expect(isPointer("---\nname: a\ndescription: b\n---\nFollow skills/a/SKILL.md\n")).toBe(false);
  });
});

describe("the skills block of AGENTS.md", () => {
  const head = "# Agent\n\nWho I am.\n\n## My skills\n\n";
  const tail = "\n\n## Notes\n\nKeep this.\n";

  test("replaces only the block and keeps the rest of the file", () => {
    const text = `${head}${skillsBlock([skill("old")])}${tail}`;
    const next = withSkillsBlock(text, [skill("a"), skill("b", "")]);
    expect(next).toBe(
      `${head}<!-- agenthub:skills:start -->\n- **a**: Does a thing. (\`skills/a/SKILL.md\`)\n- **b**: \`skills/b/SKILL.md\`\n<!-- agenthub:skills:end -->${tail}`,
    );
  });

  test("gives the same text when the block is already in step", () => {
    const text = `${head}${skillsBlock([skill("a")])}${tail}`;
    expect(withSkillsBlock(text, [skill("a")])).toBe(text);
  });

  test("adds the block at the end of a file that has none", () => {
    expect(withSkillsBlock("# Agent\n\nHello.\n\n", [skill("a")])).toBe(
      "# Agent\n\nHello.\n\n## Skills\n\n<!-- agenthub:skills:start -->\n- **a**: Does a thing. (`skills/a/SKILL.md`)\n<!-- agenthub:skills:end -->\n",
    );
  });

  test.each([
    ["a start with no end", `# A\n<!-- agenthub:skills:start -->\n- old\n\n## Notes\nMine.\n`],
    ["an end before the start", `# A\n<!-- agenthub:skills:end -->\nMine.\n<!-- agenthub:skills:start -->\n`],
    ["two blocks", `${skillsBlock([])}\nMine.\n${skillsBlock([])}\n`],
  ])("leaves a file with %s as it is", (_case, text) => {
    expect(withSkillsBlock(text, [skill("a")])).toBe(text);
  });

  test("keeps Windows line ends", () => {
    const text = `# A\r\n\r\n${skillsBlock([]).replaceAll("\n", "\r\n")}\r\nend\r\n`;
    const next = withSkillsBlock(text, [skill("a")]);
    expect(next).not.toMatch(/[^\r]\n/);
    expect(next).toContain("- **a**");
    expect(next.endsWith("\r\nend\r\n")).toBe(true);
  });
});
