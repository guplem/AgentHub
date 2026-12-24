import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { languages } from "../../src/web/app/i18n/define.ts";
import { renderLanguagePage, renderLostPage, renderRootPage } from "../page/render.tsx";
import { readAssets } from "./assets.ts";

export interface BuildOptions {
  // The folder to write. It is emptied first.
  readonly out: string;
  // The version of the latest release.
  readonly release: string;
}

const root = join(import.meta.dir, "../..");
const icons = ["favicon.svg", "favicon-32.png", "apple-touch-icon.png"];

export async function buildSite({ out, release }: BuildOptions): Promise<void> {
  const assets = await readAssets();
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "assets"), { recursive: true });
  const videos = languages.flatMap((language) => Object.values(assets.videos[language]));
  for (const asset of [assets.script, assets.font, ...videos])
    writeFileSync(join(out, "assets", asset.name), asset.bytes);
  for (const icon of icons) cpSync(join(root, "src/web/assets/icons", icon), join(out, "assets", icon));
  for (const language of languages) {
    cpSync(join(root, "site/share", `share-${language}.png`), join(out, `share-${language}.png`));
    mkdirSync(join(out, language), { recursive: true });
    writeFileSync(join(out, language, "index.html"), renderLanguagePage({ language, release, assets }));
  }
  writeFileSync(join(out, "index.html"), renderRootPage(assets));
  writeFileSync(join(out, "404.html"), renderLostPage(assets));
}
