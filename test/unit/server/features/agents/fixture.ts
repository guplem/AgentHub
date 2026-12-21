// An invented job-search agent, shaped like a real one: a `CLAUDE.md`, commands, hooks and outputs
// with spaces and accents in their names. Other tests use it to check that such a folder works as it is.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { samplePdf, sampleXlsx } from "../../../../../src/server/features/agents/sample-files.ts";

export async function makeJobSearchAgent(root: string): Promise<string> {
  const folder = join(root, "Búsqueda de empleo");
  const files: Record<string, string | Uint8Array> = {
    "CLAUDE.md": [
      "# Job search",
      "",
      "You help Alex Sample find a job as a product designer. Alex has six years of experience in",
      "apps for small shops and lives in a mid-sized city. Alex prefers remote or hybrid work.",
      "",
      "Keep a list of the applications in `data/applications.md`. Write each new CV and letter",
      "in `outputs/`. Never send anything without asking first.",
      "",
      "Write in a warm and direct tone. Short sentences. No big words.",
      "",
    ].join("\n"),
    ".claude/commands/tailor cv.md": [
      "---",
      "description: Adapts the CV to one job offer.",
      "---",
      "",
      "Ask for the job offer. Read the CV in `outputs/`.",
      "Move the most useful experience to the top and use the words of the offer.",
      "Save the new CV in `outputs/`.",
      "",
    ].join("\n"),
    ".claude/commands/cover-letter.md": [
      "# Cover letter",
      "",
      "Write a cover letter of one page for the job offer that Alex gives you.",
      "Say why Alex fits in three short paragraphs. Save it in `outputs/`.",
      "",
    ].join("\n"),
    ".claude/settings.json": JSON.stringify(
      {
        hooks: {
          PostToolUse: [{ matcher: "Write", hooks: [{ type: "command", command: "echo saved" }] }],
        },
      },
      null,
      2,
    ),
    "data/applications.md": [
      "# Applications",
      "",
      "| Company | Role | Date | State |",
      "| --- | --- | --- | --- |",
      "| Bright Studio | Product designer | 3 March | Waiting |",
      "| Little Boats | Designer | 10 March | Interview on 21 March |",
      "| North Pixel | UX designer | 14 March | No answer |",
      "",
    ].join("\n"),
    "outputs/CV Alex Sample – diseñador.md": [
      "# Alex Sample",
      "",
      "Product designer, six years of experience.",
      "",
      "## Experience",
      "- Apps for small shops: menus, orders and payments.",
      "- Design system for a team of five.",
      "",
    ].join("\n"),
    "outputs/Carta de presentación.html": [
      "<!doctype html>",
      '<html lang="es"><head><meta charset="utf-8"><title>Carta</title></head>',
      "<body><p>Hola, soy Alex Sample y me gustaría trabajar con vosotros.</p></body></html>",
      "",
    ].join("\n"),
    "outputs/CV Alex Sample.pdf": samplePdf("Alex Sample", ["Product designer", "Six years of experience"]),
    "outputs/Seguimiento ofertas.xlsx": sampleXlsx("Offers", [
      ["Company", "Role", "State"],
      ["Bright Studio", "Product designer", "Waiting"],
      ["Little Boats", "Designer", "Interview"],
    ]),
  };
  for (const [path, content] of Object.entries(files)) {
    const target = join(folder, ...path.split("/"));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  return folder;
}
