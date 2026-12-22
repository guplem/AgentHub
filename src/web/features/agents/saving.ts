import { useEffect, useRef, useState } from "react";
import { Agent, type UpdateAgentBody } from "../../../shared/agents.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// The parts of the settings. Each one says by itself that it is saved.
export type SettingsPart = "name" | "look" | "ai" | "trust" | "backup";
export type SaveState = "saving" | "saved" | "error";

export interface Saving {
  readonly states: Readonly<Partial<Record<SettingsPart, SaveState>>>;
  readonly save: (part: SettingsPart, change: UpdateAgentBody) => void;
}

// Saves each change of an agent at once, and keeps how it went for each part of the page.
export function useSaving(agentId: string, onSaved: (agent: Agent) => void): Saving {
  const [states, setStates] = useState<Saving["states"]>({});
  const sent = useRef(0);
  const shown = useRef(0);
  const toast = useToast();
  const t = useT(messages);
  // The page that says how it went may be gone when the answer comes.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const latest = useRef<Partial<Record<SettingsPart, number>>>({});
  const save = (part: SettingsPart, change: UpdateAgentBody): void => {
    // The server saves the changes in order, so the answer to the latest one holds them all. An
    // older answer that arrives late must not undo a newer change on the screen.
    sent.current += 1;
    const mine = sent.current;
    latest.current[part] = mine;
    const tell = (state: SaveState): void => {
      if (latest.current[part] === mine) setStates((before) => ({ ...before, [part]: state }));
    };
    tell("saving");
    api.patch(`/api/agents/${encodeURIComponent(agentId)}`, change, Agent).then(
      (agent) => {
        if (mine > shown.current) {
          shown.current = mine;
          onSaved(agent);
        }
        tell("saved");
      },
      () => {
        tell("error");
        if (!here.current) toast.show("error", t("saveError"));
      },
    );
  };
  return { states, save };
}

const cleanName = (text: string): string => text.replace(/\s+/g, " ").trim();

// The name to save for what stands in the field, or null when nothing changed or nothing is left.
export function nameToSave(text: string, saved: string): string | null {
  const name = cleanName(text);
  return name === "" || name === saved ? null : name;
}

// What the field shows after the saved name changed, such as from another device. The person's own
// typing stays.
export const nameAfter = (text: string, before: string, now: string): string =>
  nameToSave(text, before) === null && cleanName(text) !== "" && cleanName(text) !== now ? now : text;
