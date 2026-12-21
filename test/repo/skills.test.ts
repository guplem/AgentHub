import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const home = join(root, ".agents", "skills");
const pointers = join(root, ".claude", "skills");

function frontMatter(file: string): Record<string, string> {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  expect(lines[0]).toBe("---");
  const end = lines.indexOf("---", 1);
  expect(end).toBeGreaterThan(0);
  const fields: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const colon = line.indexOf(":");
    fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return fields;
}

const skills = readdirSync(home).sort();

test("the pointer folder holds the same skills", () => {
  expect(readdirSync(pointers).sort()).toEqual(skills);
});

for (const skill of skills) {
  test(`${skill} has a name that matches its folder and a description`, () => {
    const fields = frontMatter(join(home, skill, "SKILL.md"));
    expect(fields["name"]).toBe(skill);
    expect(fields["description"]?.length ?? 0).toBeGreaterThan(20);
  });

  test(`${skill} has a pointer with the same name and description`, () => {
    const pointer = join(pointers, skill, "SKILL.md");
    expect(existsSync(pointer)).toBe(true);
    expect(frontMatter(pointer)).toEqual(frontMatter(join(home, skill, "SKILL.md")));
    expect(readFileSync(pointer, "utf8")).toContain(`.agents/skills/${skill}/SKILL.md`);
  });
}
