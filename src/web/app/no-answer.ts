import { noAnswerKey } from "./connection.ts";
import { useT } from "./i18n/index.ts";
import { messages } from "./messages.ts";

// What to do when something did not load, for the device that shows the page.
export function useNoAnswer(): string {
  return useT(messages)(noAnswerKey(location.hostname));
}
