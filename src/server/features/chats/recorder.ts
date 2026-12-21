// Turns the events of an engine into changes of the chat.
import type { ChatChange } from "../../../shared/chat-changes.ts";
import type { EngineEvent } from "../../../shared/engine-events.ts";

export interface Recorder {
  readonly handle: (event: EngineEvent) => void;
  // Sends the text that still waits, and ends its block: something else comes next.
  readonly endText: () => void;
}

// The pieces of text of a short moment go out together, so a fast engine does not flood a phone.
export function createRecorder(
  turnId: string,
  emit: (change: ChatChange) => void,
  flushMs: number,
): Recorder {
  let texts = 0;
  let notices = 0;
  // The block that the model writes now.
  let open: string | null = null;
  let waiting = "";
  let timer: ReturnType<typeof setTimeout> | null = null;
  const steps = new Map<string, string>();

  const flush = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (waiting === "" || open === null) return;
    const text = waiting;
    waiting = "";
    emit({ t: "text-added", turnId, blockId: open, text });
  };
  const newText = (): string => {
    texts += 1;
    return `text-${String(texts)}`;
  };
  const endText = (): void => {
    flush();
    open = null;
  };

  return {
    endText,
    handle: (event) => {
      switch (event.kind) {
        case "text_delta":
          open ??= newText();
          waiting += event.text;
          if (flushMs === 0) flush();
          else timer ??= setTimeout(flush, flushMs);
          return;
        case "text": {
          flush();
          const id = open ?? newText();
          open = null;
          emit({ t: "block", turnId, block: { t: "text", id, text: event.text } });
          return;
        }
        case "tool_started":
          endText();
          steps.set(event.toolUseId, event.summary);
          emit({
            t: "block",
            turnId,
            block: { t: "step", id: `step-${event.toolUseId}`, summary: event.summary, state: "running" },
          });
          return;
        case "tool_finished": {
          const summary = steps.get(event.toolUseId);
          if (summary === undefined) return;
          emit({
            t: "block",
            turnId,
            block: {
              t: "step",
              id: `step-${event.toolUseId}`,
              summary,
              state: event.isError ? "failed" : "done",
            },
          });
          return;
        }
        // A notice does not end the text that the model writes: that text goes on in its own block.
        case "notice":
          flush();
          notices += 1;
          emit({
            t: "block",
            turnId,
            block: { t: "notice", id: `notice-${String(notices)}`, text: event.text },
          });
          return;
        // The chat shows a card when the core asks the person (`requestApproval`), not on these
        // events: with full trust or "Do not ask again", nobody is asked.
        case "approval_needed":
          endText();
          return;
        case "approval_resolved":
        case "session_started":
          return;
        case "turn_finished":
        case "turn_failed":
          endText();
          return;
      }
    },
  };
}
