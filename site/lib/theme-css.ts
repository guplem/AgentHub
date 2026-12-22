const darkBlock = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/;

// The app sets its theme with a script. The site follows the system with no script, so the dark
// tokens go into a media query. The values stay in one file, the tokens of the app.
export function followSystemTheme(tokens: string): string {
  const dark = darkBlock.exec(tokens)?.[1];
  if (dark === undefined) throw new Error("tokens.css has no dark block that the site can read.");
  return `${tokens.replace(darkBlock, "")}\n@media (prefers-color-scheme: dark) {\n  :root {${dark}}\n}\n`;
}
