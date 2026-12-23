import { useEffect, useRef, useState, type ReactNode } from "react";
import { panelSandbox } from "../../../shared/panels.ts";
import type { AgentViewProps } from "../../app/feature.ts";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { useRouter } from "../../app/router.tsx";
import { useScale } from "../../app/scale.ts";
import { Button, Card, EmptyState, Loading } from "../../app/ui/index.ts";
import { prepareChat } from "../chats/index.tsx";
import { preparedText, readPanelMessage, tappedInPanel } from "./logic.ts";
import { messages } from "./messages.ts";
import { useSettle } from "./use-settle.ts";
import { usePanel, type PanelFrame } from "./use-panel.ts";

// How long ago the person last tapped or typed in Agent Hub itself. What they do in the panel does
// not come here: it is another page.
function useOwnTap(): () => number {
  // The tap that opened the panel came before this ran.
  const at = useRef(Infinity);
  useEffect(() => {
    at.current = performance.now();
    const own = (event: Event): void => {
      at.current = event.timeStamp;
    };
    window.addEventListener("pointerdown", own, true);
    window.addEventListener("keydown", own, true);
    return () => {
      window.removeEventListener("pointerdown", own, true);
      window.removeEventListener("keydown", own, true);
    };
  }, []);
  return () => performance.now() - at.current;
}

// The agent's own panel. The page in the frame is not trusted: it has no origin, and Agent Hub hears
// only two messages from it, its height and a text for a chat.
export function PanelTab({ agent }: AgentViewProps): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  const { theme } = usePreferences();
  const { navigate } = useRouter();
  const { frame, before, loaded, problem, reload } = usePanel(agent, theme, useScale());
  const shown = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  // The panel whose code failed, and what it said.
  const [failure, setFailure] = useState<{ readonly token: string; readonly detail: string } | null>(null);
  const settle = useSettle(before !== null, (told) => {
    if (told !== null) setHeight(told);
    loaded();
  });
  const sinceOwnTap = useOwnTap();

  useEffect(() => {
    const hear = (event: MessageEvent): void => {
      const element = shown.current;
      if (element?.contentWindow !== event.source) return;
      const message = readPanelMessage(event.data);
      if (message === null) return;
      if (message.type === "agenthub.height") {
        // A new panel first shows empty, until its data comes: the page keeps its height, so it does
        // not jump away from where the person reads.
        if (before === null) setHeight(message.height);
        else settle.height(message.height);
        return;
      }
      if (message.type === "agenthub.problem") {
        if (frame !== null) setFailure({ token: frame.token, detail: preparedText(message.detail) ?? "" });
        return;
      }
      const tapped = tappedInPanel({
        active: (navigator as Partial<Navigator>).userActivation?.isActive,
        focused: document.activeElement === element,
        sinceOwnTapMs: sinceOwnTap(),
      });
      const text = preparedText(message.text);
      if (tapped && text !== null) navigate(prepareChat(agent.id, text));
    };
    window.addEventListener("message", hear);
    return () => {
      window.removeEventListener("message", hear);
    };
  });

  if (problem !== null) {
    const gone = problem === "gone";
    return (
      <EmptyState
        icon={gone ? "panel" : "wifi-off"}
        title={t(gone ? "gone" : "failed")}
        text={gone ? t("goneText") : noAnswer}
        actions={
          <Button variant="secondary" icon="refresh" onClick={reload}>
            {t("tryAgain")}
          </Button>
        }
      />
    );
  }
  if (frame === null) return <Loading what="panel" />;
  // The panel before stays in view until the new one is ready, so nothing flashes. The order never
  // changes, because a frame that moves loads again.
  const frames = [before, frame].filter((each): each is PanelFrame => each !== null);
  return (
    <>
      {failure?.token === frame.token && (
        <Card className="panel-problem">
          <p role="status">{t("problem")}</p>
          <Button
            variant="secondary"
            icon="message"
            onClick={() => {
              navigate(prepareChat(agent.id, t("fixText", { detail: failure.detail })));
            }}
          >
            {t("askFix")}
          </Button>
        </Card>
      )}
      <div className="panel" style={height === null ? undefined : { height }}>
        {frames.map((each) => {
          const current = each === frame;
          return (
            <iframe
              key={each.token}
              ref={current ? shown : undefined}
              className="panel__frame"
              data-waiting={current && before !== null ? true : undefined}
              title={t("title", { name: agent.name })}
              {...(current ? { onLoad: settle.loaded } : { "aria-hidden": true, tabIndex: -1 })}
              src={each.path}
              sandbox={panelSandbox}
              referrerPolicy="no-referrer"
              style={{ colorScheme: each.theme }}
            />
          );
        })}
      </div>
    </>
  );
}
