import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { languages, type Catalogue, type Language } from "../../src/web/app/i18n/define.ts";

// Each thing has one name in each language ("Words of the app" in AGENTS.md). These are the names
// that the glossary replaced.
const never: Readonly<Record<Language, readonly RegExp[]>> = {
  en: [
    /\bAI programs?\b/i,
    /\blog(?:ged|ging)?[ -]?in\b/i,
    /\bsafe cop(?:y|ies)\b/i,
    /\byour devices\b/i,
    /\bbring(?:s|ing)? (?:\S+ ){0,3}back\b/i,
    /\buse a folder\b/i,
  ],
  es: [
    /\bprogramas? de IA\b/i,
    /\bcopias? seguras?\b/i,
    /\btus dispositivos\b/i,
    /\bsitios?\b/i,
    /\brestaura/i,
    /\bReintentar\b/i,
    /\bVolver a probar\b/i,
  ],
  ca: [
    /\bprogram(?:a|es) d'IA\b/i,
    /\bcòpi(?:a|es) segur/i,
    /\bels teus dispositius\b/i,
    /\brestaura/i,
    /\binici(?:a|ar|at|ïs|es)? la (?:teva )?sessió\b/i,
    /\bTornar-ho a provar\b/i,
  ],
};

const root = join(import.meta.dir, "..", "..");
const catalogues = [
  ...new Bun.Glob("src/**/*messages.ts").scanSync({ cwd: root }),
  ...new Bun.Glob("src/server/cli/messages/*.ts").scanSync({ cwd: root }),
].sort();

const wrong = (language: Language, text: string): string[] =>
  never[language].flatMap((name) => name.exec(text)?.[0] ?? []);

for (const file of catalogues)
  test(`${file} uses the words of the glossary`, async () => {
    const module = (await import(join(root, file))) as Record<string, unknown>;
    const found = Object.values(module)
      .filter((value) => typeof value === "object" && value !== null && "ca" in value)
      .flatMap((catalogue) =>
        languages.flatMap((language) =>
          Object.entries((catalogue as Catalogue<string>)[language]).flatMap(([key, text]) =>
            wrong(language, text).map((name) => `${language} ${key}: ${name}`),
          ),
        ),
      );
    expect(found).toEqual([]);
  });

for (const language of languages)
  test(`the install guide in "${language}" uses the words of the glossary`, () => {
    expect(wrong(language, readFileSync(join(root, "docs/install", `${language}.md`), "utf8"))).toEqual([]);
  });
