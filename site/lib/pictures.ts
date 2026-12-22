import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Language } from "../../src/web/app/i18n/define.ts";
import { texts, type TextKey } from "../texts/index.ts";

// The pictures of the install guide (docs/install/pictures) are drawings with English words and
// fixed colours. The site puts them in the page with the words of its language and its own
// colours, so they also fit the dark theme.
const folder = join(import.meta.dir, "../../docs/install/pictures");

export const pictureNames = [
  "start-menu",
  "powershell-paste",
  "powershell-working",
  "spotlight",
  "terminal-paste",
  "terminal-working",
  "browser",
] as const;
export type PictureName = (typeof pictureNames)[number];

// The lines of the install scripts (install/install.ps1 and install.sh), in the language of the page.
const working = {
  "Hello! This puts Agent Hub on your computer.": "picHello",
  "It takes a minute or two. You only have to wait, with this window open.": "picCalm",
  "You do not need an administrator password.": "picNoPassword",
  Downloading: "picDownloading",
  "59%": "picPercent",
  "70 of 118 MB": "picAmount",
} as const;

const words: Readonly<Record<PictureName, Readonly<Record<string, TextKey>>>> = {
  "start-menu": {
    "Start menu with PowerShell typed in the search box": "picStartAlt",
    App: "picApp",
    "1. Press the Windows key": "picKey",
    "2. Type PowerShell": "picType",
    "3. Press Enter": "picEnter",
    'Do not choose "Run as administrator"': "picNoAdmin",
  },
  "powershell-paste": {
    "PowerShell window with the install line pasted": "picPasteAlt",
    "Ctrl+V to paste": "picPaste",
    "inside the window,": "picInside",
    "then press Enter": "picThenEnter",
    "Copy the line first, then paste it here.": "picCopyFirst",
    "Nothing is installed until you press Enter.": "picNothing",
  },
  "powershell-working": {
    "PowerShell window with the download on its way": "picWorkingAlt",
    ...working,
  },
  spotlight: {
    "Search box of a Mac with Terminal typed in it": "picMacSearchAlt",
    App: "picApp",
    "1. Press Command and Space": "picMacKey",
    "2. Type Terminal": "picMacType",
    "3. Press Return": "picMacEnter",
    "Command is the key with this sign, beside the space bar": "picMacCommand",
  },
  "terminal-paste": {
    "Terminal window with the install line pasted": "picMacPasteAlt",
    "Command+V to paste": "picMacPaste",
    "inside the window,": "picInside",
    "then press Return": "picMacThenEnter",
    "Copy the line first, then paste it here.": "picCopyFirst",
    "Nothing is installed until you press Return.": "picMacNothing",
  },
  "terminal-working": {
    "Terminal window with the download on its way": "picMacWorkingAlt",
    ...working,
  },
  browser: {
    "Browser showing the Agent Hub page": "picBrowserAlt",
    "The setup continues here, one step at a time.": "picContinues",
    Continue: "picContinue",
  },
};

const colours: Readonly<Record<string, string>> = {
  "#E6F2F1": "var(--surface-sunken)",
  "#fff": "var(--surface)",
  "#0F172A": "var(--text)",
  "#475569": "var(--muted)",
  "#94A3B8": "var(--border-strong)",
  "#CBD5E1": "var(--border-strong)",
  "#E2E8F0": "var(--border)",
  "#F1F5F9": "var(--surface-soft)",
  "#CCFBF1": "var(--accent-soft)",
  "#0F766E": "var(--accent)",
  // The three buttons of a window: no colours of another system.
  "#F87171": "var(--border-strong)",
  "#FBBF24": "var(--border-strong)",
  "#4ADE80": "var(--border-strong)",
};

const escape = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function pictureSvg(name: PictureName, language: Language): string {
  let svg = readFileSync(join(folder, `${name}.svg`), "utf8").trim();
  for (const [english, key] of Object.entries(words[name])) {
    const whole = `>${english}<`;
    if (!svg.includes(whole)) throw new Error(`${name}.svg no longer says "${english}".`);
    svg = svg.replaceAll(whole, `>${escape(texts[language][key])}<`);
  }
  // White letters stand on a fixed dark blue, and stay white in both themes. In the browser, they
  // stand on the accent, which is light in the dark theme.
  svg = svg.replace(
    /(<text[^>]*)fill="#fff"/g,
    `$1fill="${name === "browser" ? "var(--accent-ink)" : "white"}"`,
  );
  for (const [colour, token] of Object.entries(colours)) svg = svg.replaceAll(`"${colour}"`, `"${token}"`);
  return svg
    .replace('font-family="Segoe UI, Arial, sans-serif"', 'font-family="inherit"')
    .replace("<svg ", '<svg class="picture" ');
}
