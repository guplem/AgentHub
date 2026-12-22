// `agent-hub/theme.css`: the Cercano look for a panel. The colours come from the page's own tokens,
// so a panel always matches Agent Hub.
import type { AgentColor } from "../../../shared/agent-colors.ts";
import type { PanelTheme } from "../../../shared/panels.ts";
import tokens from "../../../web/app/styles/tokens.css" with { type: "text" };
import latin from "../../../web/assets/fonts/nunito-latin-wght-normal.woff2" with { type: "file" };
import latinExt from "../../../web/assets/fonts/nunito-latin-ext-wght-normal.woff2" with { type: "file" };
import look from "./panel.css" with { type: "text" };

export const fontFiles: Readonly<Record<string, string>> = {
  "nunito.woff2": latin,
  "nunito-ext.woff2": latinExt,
};

function block(selector: string): string {
  const start = tokens.indexOf(`${selector} {`);
  const from = tokens.indexOf("{", start) + 1;
  return start < 0 ? "" : tokens.slice(from, tokens.indexOf("}", from)).trim();
}
const light = block(":root");
const dark = block(':root[data-theme="dark"]');

export function themeCss(theme: PanelTheme, color: AgentColor): string {
  return [
    ":root {",
    light,
    ...(theme === "dark" ? [dark] : []),
    `--agent-bg: var(--agent-${color}-bg);`,
    `--agent-ink: var(--agent-${color}-ink);`,
    "}",
    look,
  ].join("\n");
}
