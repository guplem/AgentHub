import { useT } from "../../../app/i18n/index.ts";
import { shownName } from "./logic.ts";
import { messages } from "./messages.ts";

// Gives the plain name of a file of an agent, the same as in the files tab, for other features.
export function useShownName(): (path: string) => string {
  const t = useT(messages);
  return (path) => {
    const shown = shownName(path, null);
    return "t" in shown ? t(shown.t) : shown.name;
  };
}
