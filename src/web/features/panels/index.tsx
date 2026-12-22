import type { WebFeature } from "../../app/feature.ts";
import { text } from "../../app/i18n/index.ts";
import { messages } from "./messages.ts";
import { PanelTab } from "./PanelTab.tsx";
import "./panels.css";

// The agent's own panel: the first tab of an agent whose folder has an `index.html`.
export const feature: WebFeature = {
  id: "panels",
  agent: {
    tabs: [
      {
        id: "panel",
        label: text(messages, "tab"),
        icon: "panel",
        order: 5,
        shows: (layout) => layout.panel,
        Panel: PanelTab,
      },
    ],
  },
};
