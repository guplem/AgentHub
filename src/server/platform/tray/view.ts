// What the tray icon shows. A script only draws it; this file decides it.
import type { DesktopStatus } from "../../../shared/desktop.ts";
import { translate, type Language } from "../texts.ts";
import { messages } from "./messages.ts";

// What the supervisor knows, apart from the server's own answers.
export type TrayPhase =
  | { readonly kind: "starting" }
  | { readonly kind: "running" }
  | { readonly kind: "waiting"; readonly afterMs: number }
  | { readonly kind: "port_taken"; readonly port: number }
  | { readonly kind: "failed" }
  | { readonly kind: "stopped" };

export interface TrayInput {
  readonly phase: TrayPhase;
  // The server's last answer, or null when it did not answer.
  readonly status: DesktopStatus | null;
  readonly language: Language;
  // False when AGENTHUB_PORT fixes the port: then the menu offers no other one.
  readonly canChangePort: boolean;
  // True in the menu bar of a Mac, where a click opens the menu: then no text asks for a click.
  readonly menuFirst?: boolean;
}

// One state of the icon. The colours come from the app icon (teal) and the Cercano style.
export interface TrayView {
  // The colour of the rounded square behind the speech bubble.
  readonly background: string;
  // A small dot at the corner, or null.
  readonly badge: string | null;
  // True for a problem: the bubble shows "!" instead of the three dots, so it shows without colour too.
  readonly alert: boolean;
  readonly tooltip: string;
  readonly canOpen: boolean;
  // True when the menu offers "Use another port".
  readonly portAction: boolean;
  readonly labels: {
    readonly open: string;
    readonly restart: string;
    readonly usePort: string;
    readonly quit: string;
  };
}

const inMenu: Partial<Record<keyof (typeof messages)["en"], keyof (typeof messages)["en"]>> = {
  running: "runningMenu",
  needsYou: "needsYouMenu",
  portTaken: "portTakenMenu",
  failedSettings: "failedMenu",
  notAnswering: "notAnsweringMenu",
};

const teal = "#0F766E";
const grey = "#6B7280";
const blue = "#2563EB";
const orange = "#EA580C";
const red = "#DC2626";

// Windows refuses a tooltip longer than this.
const tooltipLimit = 63;

export function trayView(input: TrayInput): TrayView {
  const say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
    translate(messages, input.language, (input.menuFirst === true ? inMenu[key] : undefined) ?? key, values);
  const labels = { open: say("open"), restart: say("restart"), usePort: say("usePort"), quit: say("quit") };
  const view = (
    words: string,
    background: string,
    badge: string | null,
    canOpen: boolean,
    portAction = false,
  ): TrayView => {
    const alert = background === red || badge === red;
    const tooltip = `Agent Hub: ${words}`;
    return {
      background,
      badge,
      alert,
      tooltip: tooltip.length > tooltipLimit ? `${tooltip.slice(0, tooltipLimit - 1)}…` : tooltip,
      canOpen,
      portAction,
      labels,
    };
  };
  const phase = input.phase;
  if (phase.kind === "port_taken")
    return view(
      say(input.canChangePort ? "portTaken" : "portTakenFixed", { port: phase.port }),
      red,
      null,
      false,
      input.canChangePort,
    );
  if (phase.kind === "failed") return view(say("failedSettings"), red, null, false);
  if (phase.kind === "stopped") return view(say("stopped"), grey, null, false);
  if (phase.kind === "waiting") {
    return view(say("failedWaiting", { seconds: Math.ceil(phase.afterMs / 1000) }), red, null, false);
  }
  if (input.status === null) {
    return phase.kind === "starting"
      ? view(say("starting"), grey, null, false)
      : view(say("notAnswering"), grey, red, false);
  }
  if (input.status.activity === "needs_you") return view(say("needsYou"), teal, orange, true);
  if (input.status.activity === "working") return view(say("working"), teal, blue, true);
  return view(say("running"), teal, null, true);
}
