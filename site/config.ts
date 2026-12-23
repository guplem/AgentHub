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

export type InstallSystem = "windows" | "linux" | "mac";

// The guide starts with Windows. The other systems go straight to their own part.
const guidePart: Readonly<Record<InstallSystem, Readonly<Record<Language, string>>>> = {
  windows: { en: "", es: "", ca: "" },
  linux: { en: "#linux", es: "#linux", ca: "#linux" },
  mac: { en: "#mac-in-testing", es: "#mac-en-pruebas", ca: "#mac-en-proves" },
};

export const links = {
  repository,
  issues: `${repository}/issues`,
  maker: "https://triunitystudios.com/",
  license: `${repository}/blob/main/LICENSE`,
  installGuide: (language: Language, system: InstallSystem): string =>
    `${repository}/blob/main/docs/install/${language}.md${guidePart[system][language]}`,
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

// The same lines as README.md and docs/install/*.md. On Windows, a person removes it in the settings.
export const installLines: Readonly<
  Record<InstallSystem, { readonly install: string; readonly remove?: string; readonly script: string }>
> = {
  windows: {
    install: `irm ${download}/install.ps1 | iex`,
    script: `${repository}/blob/main/install/install.ps1`,
  },
  linux: shell,
  mac: shell,
};
