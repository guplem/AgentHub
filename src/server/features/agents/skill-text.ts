// The text side of skills, with no file access: the front matter of a SKILL.md, the pointer files,
// and the skills block of AGENTS.md.
import type { Skill } from "../../../shared/agents.ts";

export interface SkillHead {
  readonly name: string | null;
  readonly description: string | null;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  const quoted = /^(["'])(.*)\1$/s.exec(trimmed);
  return quoted === null ? trimmed : (quoted[2] ?? "");
}

// Reads `name` and `description` from the `---` block at the top of a skill. A folded value
// (`description: >` and indented lines below) is joined into one line.
export function readSkillHead(text: string): SkillHead {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const head: Record<string, string> = {};
  if (lines[0]?.trim() === "---") {
    for (let index = 1; index < lines.length; index += 1) {
      const line = lines[index] ?? "";
      if (line.trim() === "---") break;
      const field = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
      if (field === null) continue;
      const key = field[1] ?? "";
      let value = field[2] ?? "";
      if (/^[>|][-+]?$/.test(value.trim())) {
        const parts: string[] = [];
        while (/^\s+\S/.test(lines[index + 1] ?? "")) {
          index += 1;
          parts.push((lines[index] ?? "").trim());
        }
        value = parts.join(" ");
      }
      head[key] = unquote(value);
    }
  }
  const name = head["name"];
  const description = head["description"];
  return {
    name: name === undefined || name === "" ? null : name,
    description: description === undefined || description === "" ? null : description,
  };
}

// The first line of text that is not front matter or a heading mark, for a command with no description.
export function firstLine(text: string): string {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let start = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    start = end === -1 ? 0 : end + 1;
  }
  for (const line of lines.slice(start)) {
    const plain = line.replace(/^#+\s*/, "").trim();
    if (plain !== "") return plain;
  }
  return "";
}

const pointerMark = "<!-- agenthub:pointer -->";

function yamlValue(value: string): string {
  return JSON.stringify(value.replace(/\s+/g, " ").trim());
}

// The pointer that lets a vendor's app find `skills/<name>/SKILL.md`.
// `folder` is the name of the skill's folder in `skills/`, when it differs from its name.
export function pointerText(name: string, description: string, folder: string = name): string {
  return [
    "---",
    `name: ${yamlValue(name)}`,
    `description: ${yamlValue(description)}`,
    "---",
    "",
    pointerMark,
    `Follow \`skills/${folder}/SKILL.md\` in the root of this agent's folder.`,
    "",
  ].join("\n");
}

// True for a file that Agent Hub wrote as a pointer, so it may change or remove it.
export function isPointer(text: string): boolean {
  return text.includes(pointerMark);
}

const blockStart = "<!-- agenthub:skills:start -->";
const blockEnd = "<!-- agenthub:skills:end -->";

function blockLines(skills: readonly Skill[]): string[] {
  return skills.map((skill) =>
    skill.description === ""
      ? `- **${skill.name}**: \`${skill.path}\``
      : `- **${skill.name}**: ${skill.description} (\`${skill.path}\`)`,
  );
}

// The marked block that lists the skills in AGENTS.md.
export function skillsBlock(skills: readonly Skill[]): string {
  return [blockStart, ...blockLines(skills), blockEnd].join("\n");
}

const count = (text: string, part: string): number => text.split(part).length - 1;

// AGENTS.md with its skills block in step. Only the block changes. A file with no marker gets a block
// at its end, under a heading. A file whose markers are broken (one missing, doubled, or in the
// wrong order) stays as it is, so the person's own text is never replaced. Returns the same text
// when nothing changes.
export function withSkillsBlock(text: string, skills: readonly Skill[], heading = "## Skills"): string {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const block = skillsBlock(skills).replaceAll("\n", newline);
  const starts = count(text, blockStart);
  const ends = count(text, blockEnd);
  if (starts === 1 && ends === 1) {
    const start = text.indexOf(blockStart);
    const end = text.indexOf(blockEnd);
    if (end < start) return text;
    return `${text.slice(0, start)}${block}${text.slice(end + blockEnd.length)}`;
  }
  if (starts !== 0 || ends !== 0) return text;
  const body = [heading, "", block, ""].join(newline);
  const trimmed = text.replace(/\s+$/, "");
  return trimmed === "" ? body : `${trimmed}${newline}${newline}${body}`;
}
