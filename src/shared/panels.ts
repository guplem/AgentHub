import { z } from "zod";
import { defineEvent } from "./events.ts";

// An agent's own panel: the `index.html` at the top of its folder, which the agent writes. It is
// untrusted: the page shows it in a frame with these rights only. No `allow-same-origin` keeps it
// without an origin, so without Agent Hub's cookies, storage and API.
export const panelSandbox = "allow-scripts";

// Where a panel is served, under a random token that Agent Hub gives to the page that shows it.
export const panelPrefix = "/panels/";

export const PanelTheme = z.enum(["light", "dark"]);
export type PanelTheme = z.infer<typeof PanelTheme>;

// The sizes of the page around the panel (`src/web/app/scale.ts`). The frame cannot tell them, because
// it is narrower than the window.
export const PanelScale = z.enum(["large", "compact"]);
export type PanelScale = z.infer<typeof PanelScale>;

export const OpenPanelBody = z.object({ theme: PanelTheme, scale: PanelScale.default("large") });

export const PanelAddress = z.object({
  token: z.string().min(1),
  // The address for the frame, such as `/panels/<token>/`.
  path: z.string().startsWith(panelPrefix),
  // The token ends after this time, unless the page renews it.
  lifeMs: z.number().positive(),
});
export type PanelAddress = z.infer<typeof PanelAddress>;

export const PanelTokenBody = z.object({ token: z.string().min(1).max(200) });

// The reason in an error answer: the folder has no `index.html`, or the token ended.
export const panelErrors = ["no-panel", "panel-ended"] as const;

// A file that an open panel read is different now, so the panel shows old data.
export const panelsChanged = defineEvent("panels.changed", z.object({ agentId: z.string() }));

// What a panel may tell the page around it, with `parent.postMessage`. "chat": open a new chat with
// this text, not sent. Agent Hub's own script in the panel sends the others: "height" is how tall the
// content is, and "problem" says that the code of the panel failed.
export const PanelMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("agenthub.chat"), text: z.string().max(10_000) }),
  z.object({ type: z.literal("agenthub.height"), height: z.number().nonnegative() }),
  z.object({ type: z.literal("agenthub.problem"), detail: z.string().max(1_000) }),
]);
export type PanelMessage = z.infer<typeof PanelMessage>;
