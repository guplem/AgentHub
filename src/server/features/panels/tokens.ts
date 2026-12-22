// The random tokens that open a panel. A sandboxed page sends no cookie, so its address is the key:
// only a page that passed the API's checks gets one, for one agent, and it ends soon unless renewed.
import type { PanelScale, PanelTheme } from "../../../shared/panels.ts";
import type { PanelReads } from "./reads.ts";

export const panelLifeMs = 15 * 60_000;
const most = 200;

export interface OpenPanel {
  readonly token: string;
  readonly agentId: string;
  readonly theme: PanelTheme;
  readonly scale: PanelScale;
  // What the panel read, to know when it shows old data.
  readonly reads: PanelReads;
  // True once the device that opened it may not use Agent Hub any more.
  readonly revoked: () => boolean;
}

export interface PanelTokens {
  readonly open: (panel: Omit<OpenPanel, "token">) => OpenPanel;
  readonly get: (token: string) => OpenPanel | null;
  // Gives the token its whole life again. False when it ended.
  readonly renew: (token: string) => boolean;
  readonly close: (token: string) => void;
  readonly list: () => OpenPanel[];
}

export function panelTokens(now: () => number): PanelTokens {
  const panels = new Map<string, { readonly panel: OpenPanel; endsAt: number }>();
  const clean = (): void => {
    for (const [token, each] of panels) if (each.endsAt <= now()) panels.delete(token);
  };
  const live = (token: string): { readonly panel: OpenPanel; endsAt: number } | null => {
    clean();
    return panels.get(token) ?? null;
  };
  return {
    open: (fields) => {
      clean();
      for (const token of [...panels.keys()].slice(0, Math.max(0, panels.size - most + 1)))
        panels.delete(token);
      const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
      const panel = { ...fields, token };
      panels.set(token, { panel, endsAt: now() + panelLifeMs });
      return panel;
    },
    get: (token) => live(token)?.panel ?? null,
    renew: (token) => {
      const found = live(token);
      if (found === null) return false;
      found.endsAt = now() + panelLifeMs;
      return true;
    },
    close: (token) => {
      panels.delete(token);
    },
    list: () => {
      clean();
      return [...panels.values()].map((each) => each.panel);
    },
  };
}
