import { PanelMessage } from "../../../shared/panels.ts";

const maxText = 2_000;

// The text that a panel prepared for a chat, as the person will read it: only what shows on the
// screen, so nothing hides in it. Null when nothing is left.
export function preparedText(text: string): string | null {
  const clean = text
    .replace(/\r\n?/g, "\n")
    // Control characters but the new line, and characters that hide or turn text around.
    .replace(/(?!\n)[\p{Cc}\p{Zl}\p{Zp}]/gu, " ")
    .replace(
      /[\u00ad\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\u{e0000}-\u{e007f}]/gu,
      "",
    )
    .replace(/[^\S\n]{3,}/g, "  ")
    .replace(/\n\s*\n/g, "\n\n")
    .trim();
  return clean === "" ? null : clean.slice(0, maxText);
}

export interface TapSigns {
  // The browser says that the person just tapped or typed. Undefined when it cannot tell.
  readonly active: boolean | undefined;
  // The panel has the focus of the page, as after a tap in it.
  readonly focused: boolean;
  // Since the last tap of the person outside the panel.
  readonly sinceOwnTapMs: number;
}

// A tap counts for the browser for about this long.
const tapMs = 5_000;

// Whether the person tapped in the panel just now. A tap elsewhere in Agent Hub, such as the one
// that opened the panel, looks the same to the browser for a few seconds, and does not count.
export function tappedInPanel({ active, focused, sinceOwnTapMs }: TapSigns): boolean {
  if (active === undefined) return focused;
  return active && (focused || sinceOwnTapMs > tapMs);
}

const least = 120;
const most = 12_000;

export function readPanelMessage(data: unknown): PanelMessage | null {
  const parsed = PanelMessage.safeParse(data);
  if (!parsed.success) return null;
  if (parsed.data.type !== "agenthub.height") return parsed.data;
  return { ...parsed.data, height: Math.min(most, Math.max(least, Math.ceil(parsed.data.height))) };
}
