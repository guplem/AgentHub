import { describe, expect, test } from "bun:test";
import type { DesktopStatus } from "../../../../../src/shared/desktop.ts";
import { languages } from "../../../../../src/server/platform/texts.ts";
import { trayView, type TrayPhase } from "../../../../../src/server/platform/tray/view.ts";

function status(activity: DesktopStatus["activity"]): DesktopStatus {
  return {
    app: "agenthub",
    version: "1.0.0",
    port: 7460,
    activity,
    supervised: true,
    pid: 1,
    startedAt: "2026-01-01T00:00:00.000Z",
  };
}

const teal = "#0F766E";
const grey = "#6B7280";
const red = "#DC2626";
const blue = "#2563EB";
const orange = "#EA580C";

const stoppedPhases: readonly TrayPhase[] = [
  { kind: "waiting", afterMs: 5_000 },
  { kind: "port_taken", port: 7460 },
  { kind: "failed" },
  { kind: "stopped" },
];

describe("trayView", () => {
  test("on a Mac a click opens the menu, so no state asks for a click", () => {
    for (const language of languages)
      for (const phase of [...stoppedPhases, { kind: "running" }] as const)
        for (const each of [null, status("idle"), status("needs_you")]) {
          const view = trayView({ phase, status: each, language, canChangePort: true, menuFirst: true });
          expect(view.tooltip).not.toMatch(/clic/i);
          expect(view.tooltip).not.toMatch(/arreglar|to fix/);
        }
  });

  test("a start with no answer is grey with no badge, and the menu cannot open the app", () => {
    const view = trayView({ phase: { kind: "starting" }, status: null, language: "en", canChangePort: true });
    expect(view).toMatchObject({ background: grey, badge: null, canOpen: false, portAction: false });
    expect(view.tooltip).toBe("Agent Hub: Starting…");
  });

  test("a running server with no answer is grey with a red badge", () => {
    const view = trayView({ phase: { kind: "running" }, status: null, language: "en", canChangePort: true });
    expect(view).toMatchObject({ background: grey, badge: red, canOpen: false, portAction: false });
    expect(view.tooltip).toBe("Agent Hub: Not answering. Right-click, then Restart");
  });

  test("each activity of a running server gives its colour and badge", () => {
    const expected = { idle: null, working: blue, needs_you: orange } as const;
    for (const phase of [{ kind: "starting" }, { kind: "running" }] as const) {
      for (const activity of ["idle", "working", "needs_you"] as const) {
        const view = trayView({ phase, status: status(activity), language: "en", canChangePort: true });
        expect(view).toMatchObject({
          background: teal,
          badge: expected[activity],
          canOpen: true,
          portAction: false,
        });
      }
    }
  });

  test("a waiting phase is red, rounds the wait up to seconds and cannot open", () => {
    const view = trayView({
      phase: { kind: "waiting", afterMs: 4_200 },
      status: null,
      language: "en",
      canChangePort: true,
    });
    expect(view).toMatchObject({ background: red, badge: null, canOpen: false, portAction: false });
    expect(view.tooltip).toBe("Agent Hub: Stopped on an error. Starts again in 5 s");
  });

  test("a taken port is red, names the port and offers another port", () => {
    const view = trayView({
      phase: { kind: "port_taken", port: 7460 },
      status: null,
      language: "en",
      canChangePort: true,
    });
    expect(view).toMatchObject({ background: red, badge: null, canOpen: false, portAction: true });
    expect(view.tooltip).toContain("7460");
  });

  test("a failed phase is red and a stopped phase is grey, neither can open", () => {
    expect(
      trayView({ phase: { kind: "failed" }, status: null, language: "en", canChangePort: true }),
    ).toMatchObject({
      background: red,
      badge: null,
      canOpen: false,
      portAction: false,
    });
    expect(
      trayView({ phase: { kind: "stopped" }, status: null, language: "en", canChangePort: true }),
    ).toMatchObject({
      background: grey,
      badge: null,
      canOpen: false,
      portAction: false,
    });
  });

  test("an answer never shows over a waiting, port taken, failed or stopped phase", () => {
    for (const phase of stoppedPhases) {
      for (const activity of ["idle", "working", "needs_you"] as const) {
        const withStatus = trayView({ phase, status: status(activity), language: "en", canChangePort: true });
        expect(withStatus).toEqual(trayView({ phase, status: null, language: "en", canChangePort: true }));
        expect(withStatus.canOpen).toBe(false);
        expect(withStatus.badge).toBeNull();
      }
    }
  });

  test("the alert is on for a taken port, a failure, a wait, and a server that does not answer", () => {
    const phases: TrayPhase[] = [
      { kind: "starting" },
      { kind: "running" },
      { kind: "waiting", afterMs: 5_000 },
      { kind: "port_taken", port: 7460 },
      { kind: "failed" },
      { kind: "stopped" },
    ];
    const red = new Set(["port_taken", "failed", "waiting"]);
    for (const phase of phases) {
      for (const answer of [null, status("idle")]) {
        const view = trayView({ phase, status: answer, language: "en", canChangePort: true });
        const silent = phase.kind === "running" && answer === null;
        expect(view.alert).toBe(red.has(phase.kind) || silent);
      }
    }
  });

  test("a taken port offers no other port when the port is fixed", () => {
    const view = trayView({
      phase: { kind: "port_taken", port: 7460 },
      status: null,
      language: "en",
      canChangePort: false,
    });
    expect(view.portAction).toBe(false);
    expect(view.alert).toBe(true);
  });

  test("the tooltip never passes 63 characters, in any language", () => {
    const phases: TrayPhase[] = [
      { kind: "starting" },
      { kind: "running" },
      { kind: "waiting", afterMs: 99_999_000_000 },
      { kind: "port_taken", port: 65_535 },
      { kind: "port_taken", port: 123_456_789 },
      { kind: "failed" },
      { kind: "stopped" },
    ];
    for (const language of languages) {
      for (const phase of phases) {
        for (const answer of [null, status("idle"), status("working"), status("needs_you")]) {
          const view = trayView({ phase, status: answer, language, canChangePort: true });
          expect(view.tooltip.length).toBeLessThanOrEqual(63);
          expect(view.tooltip.startsWith("Agent Hub: ")).toBe(true);
        }
      }
    }
  });

  test("a tooltip that is too long ends with an ellipsis", () => {
    const view = trayView({
      phase: { kind: "waiting", afterMs: 9e20 },
      status: null,
      language: "ca",
      canChangePort: true,
    });
    expect(view.tooltip).toHaveLength(63);
    expect(view.tooltip.endsWith("…")).toBe(true);
  });

  test("Spanish and Catalan labels and tooltips differ from English", () => {
    const english = trayView({
      phase: { kind: "running" },
      status: status("idle"),
      language: "en",
      canChangePort: true,
    });
    expect(english.labels).toEqual({
      open: "Open Agent Hub",
      restart: "Restart",
      usePort: "Use another address",
      quit: "Quit Agent Hub",
    });
    for (const language of ["es", "ca"] as const) {
      const view = trayView({
        phase: { kind: "running" },
        status: status("idle"),
        language,
        canChangePort: true,
      });
      for (const key of ["open", "restart", "usePort", "quit"] as const)
        expect(view.labels[key]).not.toBe(english.labels[key]);
      expect(view.tooltip).not.toBe(english.tooltip);
    }
  });

  test("the port is named in every language", () => {
    for (const language of languages) {
      const view = trayView({
        phase: { kind: "port_taken", port: 7461 },
        status: null,
        language,
        canChangePort: true,
      });
      expect(view.tooltip).toContain("7461");
    }
  });
});

test("with AGENTHUB_PORT, a taken port says to close the other program, and offers no other address", () => {
  const view = trayView({
    phase: { kind: "port_taken", port: 7460 },
    status: null,
    language: "en",
    canChangePort: false,
  });
  expect(view.tooltip).toContain("Close the other program");
  expect(view.portAction).toBe(false);
});

test("a server that does not answer shows the alert mark too", () => {
  expect(
    trayView({ phase: { kind: "running" }, status: null, language: "en", canChangePort: true }).alert,
  ).toBe(true);
});
