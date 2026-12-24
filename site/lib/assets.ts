import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Language } from "../../src/web/app/i18n/define.ts";
import { followSystemTheme } from "./theme-css.ts";

const root = join(import.meta.dir, "../..");
const app = join(root, "src/web");
// In this order: a later file may refine an earlier one.
const styleFiles = [
  "base",
  "controls",
  "header",
  "hero",
  "video",
  "agent",
  "examples",
  "sheets",
  "phone",
  "trust",
  "cost",
  "install",
  "end",
  "motion",
];

export interface Asset {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface Assets {
  readonly css: string;
  readonly script: Asset;
  readonly font: Asset;
  // The one-minute video of each language, and the picture that stands there before it plays.
  readonly videos: Readonly<Record<Language, { readonly film: Asset; readonly poster: Asset }>>;
}

// The name changes with the content, so a browser never keeps an old file.
function named(name: string, extension: string, bytes: Uint8Array): Asset {
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 10);
  return { name: `${name}-${hash}.${extension}`, bytes };
}

export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/ ?([{};,]) ?/g, "$1")
    .replaceAll(";}", "}")
    .trim();
}

function videoOf(language: Language): { readonly film: Asset; readonly poster: Asset } {
  const file = (extension: string): Asset =>
    named(`video-${language}`, extension, readFileSync(join(root, "site/video", `${language}.${extension}`)));
  return { film: file("mp4"), poster: file("webp") };
}

export async function readAssets(): Promise<Assets> {
  const styles = styleFiles.map((file) => readFileSync(join(root, "site/styles", `${file}.css`), "utf8"));
  const tokens = followSystemTheme(readFileSync(join(app, "app/styles/tokens.css"), "utf8"));
  const built = await Bun.build({
    entrypoints: [join(root, "site/client/main.ts")],
    minify: true,
    target: "browser",
    format: "iife",
  });
  const script = built.outputs[0];
  if (!built.success || script === undefined) throw new Error("The script of the site did not build.");
  return {
    css: minifyCss([tokens, ...styles].join("\n")),
    script: named("site", "js", new Uint8Array(await script.arrayBuffer())),
    font: named("nunito", "woff2", readFileSync(join(app, "assets/fonts/nunito-latin-wght-normal.woff2"))),
    videos: { en: videoOf("en"), es: videoOf("es"), ca: videoOf("ca") },
  };
}
