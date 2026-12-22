// The example agent that waits in the demo's Google Drive. All data is invented.
import { agentsFileText } from "./create.ts";
import type { DemoAgent } from "./demo-types.ts";

export function tripPlanner(): DemoAgent {
  return {
    folder: "Trip planner",
    name: "Trip planner",
    color: "teal",
    icon: "calendar",
    files: {
      "AGENTS.md": agentsFileText({
        name: "Trip planner",
        purpose: "Plan short family trips by train, with one quiet afternoon each day.",
        language: "en",
      }),
      "CLAUDE.md": "@AGENTS.md\n",
      "memory/family.md":
        "# Family\n\n- Two adults and one child of seven\n- We like the sea and old towns\n",
    },
  };
}
