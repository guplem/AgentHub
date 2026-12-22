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

const macPart: Readonly<Record<Language, string>> = {
  en: "#mac-in-testing",
  es: "#mac-en-pruebas",
  ca: "#mac-en-proves",
};

export type InstallSystem = "windows" | "linux" | "mac";

export const links = {
  repository,
  issues: `${repository}/issues`,
  maker: "https://triunitystudios.com/",
  license: `${repository}/blob/main/LICENSE`,
  // The guide starts with Windows. A Mac goes straight to its own part.
  installGuide: (language: Language, system: InstallSystem): string =>
    `${repository}/blob/main/docs/install/${language}.md${system === "mac" ? macPart[language] : ""}`,
  // The tutorial has no Catalan version, so Catalan leads to the Spanish one.
  tutorial: (language: Language): string => (language === "en" ? tutorial.en : tutorial.es),
} as const;

const download = `${repository}/releases/latest/download`;

// Linux and a Mac share one script.
const shell = {
  install: `curl -fsSL ${download}/install.sh | sh`,
  remove: `curl -fsSL ${download}/uninstall.sh | sh`,
  script: `${repository}/blob/main/install/install.sh`,
};

// The same lines as README.md and docs/install/*.md.
export const installLines: Readonly<
  Record<InstallSystem, { readonly install: string; readonly remove: string; readonly script: string }>
> = {
  windows: {
    install: `irm ${download}/install.ps1 | iex`,
    remove: `irm ${download}/uninstall.ps1 | iex`,
    script: `${repository}/blob/main/install/install.ps1`,
  },
  linux: shell,
  mac: shell,
};
