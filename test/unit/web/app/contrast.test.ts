import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { agentColors } from "../../../../src/shared/agent-colors.ts";

// Small text needs a contrast of 4.5:1 on every surface where the app puts it.
const css = readFileSync(join(import.meta.dir, "../../../../src/web/app/styles/tokens.css"), "utf8");
const [light = "", dark = ""] = css.split(':root[data-theme="dark"]');

function luminance(theme: string, token: string): number {
  const hex = new RegExp(`--${token}: #([0-9a-f]{6});`).exec(theme)?.[1];
  if (hex === undefined) throw new Error(`--${token} is not a colour`);
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(theme: string, ink: string, surface: string): number {
  const [high = 0, low = 0] = [luminance(theme, ink), luminance(theme, surface)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

const pairs = [
  ...["bg", "surface", "surface-soft", "surface-sunken", "accent-soft"].map((on) => ["muted", on] as const),
  ...["text", "danger"].map((ink) => [ink, "danger-soft"] as const),
  ["accent", "surface"] as const,
  ["accent-soft-ink", "accent-soft"] as const,
  ["success", "surface"] as const,
  // The page of an agent uses its colour in place of the accent.
  ...agentColors.flatMap((color) =>
    [`agent-${color}-bg`, "surface", "surface-soft", "bg"].map((on) => [`agent-${color}-ink`, on] as const),
  ),
];

for (const [name, theme] of [
  ["light", light],
  ["dark", dark],
] as const)
  for (const [ink, surface] of pairs)
    test(`${name}: ${ink} on ${surface} is easy to read`, () => {
      expect(contrast(theme, ink, surface)).toBeGreaterThanOrEqual(4.5);
    });
