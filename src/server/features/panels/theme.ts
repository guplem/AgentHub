// `agent-hub/theme.css`: the Cercano look for a panel. The colours and the sizes come from the
// page's own tokens, so a panel always matches Agent Hub.
import type { AgentColor } from "../../../shared/agent-colors.ts";
import type { PanelScale, PanelTheme } from "../../../shared/panels.ts";
import tokens from "../../../web/app/styles/tokens.css" with { type: "text" };
import latin from "../../../web/assets/fonts/nunito-latin-wght-normal.woff2" with { type: "file" };
import latinExt from "../../../web/assets/fonts/nunito-latin-ext-wght-normal.woff2" with { type: "file" };
import look from "./panel.css" with { type: "text" };

export const fontFiles: Readonly<Record<string, string>> = {
  "nunito.woff2": latin,
  "nunito-ext.woff2": latinExt,
};

// A computer with Windows may keep the file with other line ends.
const source = tokens.replaceAll("\r\n", "\n");

function block(selector: string): string {
  const start = source.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no block "${selector}" for the panels.`);
  const from = start + selector.length + 2;
  return source.slice(from, source.indexOf("}", from)).trim();
}
const light = block(":root");
const large = block(":root,\n.shell--focus");
const compact = block("(pointer: fine) {\n  :root");
const dark = block(':root[data-theme="dark"]');

export function themeCss(theme: PanelTheme, scale: PanelScale, color: AgentColor): string {
  return [
    ":root {",
    light,
    large,
    ...(scale === "compact" ? [compact] : []),
    ...(theme === "dark" ? [dark] : []),
    `--agent-bg: var(--agent-${color}-bg);`,
    `--agent-ink: var(--agent-${color}-ink);`,
    "}",
    look,
  ].join("\n");
}
