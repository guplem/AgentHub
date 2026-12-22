import instructions from "./instructions.md" with { type: "text" };
import { memory } from "./memory.ts";
import meet from "./skills/get-to-know-me.md" with { type: "text" };
import plan from "./skills/plan-my-week.md" with { type: "text" };
import remember from "./skills/remember-this.md" with { type: "text" };

export const en = {
  "AGENTS.md": instructions,
  ...memory,
  "skills/get-to-know-me/SKILL.md": meet,
  "skills/plan-my-week/SKILL.md": plan,
  "skills/remember-this/SKILL.md": remember,
};
