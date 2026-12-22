import type { Language } from "../src/web/app/i18n/define.ts";

// The public address of the site, with a slash at the end. GitHub Pages serves this repository
// under the owner's own domain. Only the head of each page uses it: every link inside is relative.
export const siteAddress = "https://triunitystudios.com/AgentHub/";

export const repositoryName = "guplem/AgentHub";
const repository = `https://github.com/${repositoryName}`;
const tutorial = {
  en: "https://triunitystudios.com/blog/your-first-agent/",
  es: "https://triunitystudios.com/blog/tu-primer-agente/",
};

export const links = {
  repository,
  issues: `${repository}/issues/new`,
  maker: "https://triunitystudios.com/",
  license: `${repository}/blob/main/LICENSE`,
  installGuide: (language: Language): string => `${repository}/blob/main/docs/install/${language}.md`,
  // The tutorial has no Catalan version, so Catalan leads to the Spanish one.
  tutorial: (language: Language): string => (language === "en" ? tutorial.en : tutorial.es),
} as const;

const download = `${repository}/releases/latest/download`;

export type InstallSystem = "windows" | "linux";

// The same lines as README.md and docs/install/*.md.
export const installLines: Readonly<
  Record<InstallSystem, { readonly install: string; readonly remove: string; readonly script: string }>
> = {
  windows: {
    install: `irm ${download}/install.ps1 | iex`,
    remove: `irm ${download}/uninstall.ps1 | iex`,
    script: `${repository}/blob/main/install/install.ps1`,
  },
  linux: {
    install: `curl -fsSL ${download}/install.sh | sh`,
    remove: `curl -fsSL ${download}/uninstall.sh | sh`,
    script: `${repository}/blob/main/install/install.sh`,
  },
};
