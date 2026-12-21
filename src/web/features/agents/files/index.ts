import { text } from "../../../app/i18n/index.ts";
import type { AgentTab } from "../../../app/feature.ts";
import { FilesTab } from "./FilesTab.tsx";
import { messages } from "./messages.ts";

// The files tab of every agent. Other features add their tabs before it (lower order).
export const filesTab: AgentTab = {
  id: "files",
  label: text(messages, "tab"),
  icon: "folder",
  order: 30,
  Panel: FilesTab,
};
