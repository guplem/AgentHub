import instructions from "./instructions.md" with { type: "text" };
import { memory } from "./memory.ts";
import meet from "./skills/coneix-me.md" with { type: "text" };
import plan from "./skills/planifica-la-meva-setmana.md" with { type: "text" };
import remember from "./skills/recorda-aixo.md" with { type: "text" };

export const ca = {
  "AGENTS.md": instructions,
  ...memory,
  "skills/coneix-me/SKILL.md": meet,
  "skills/planifica-la-meva-setmana/SKILL.md": plan,
  "skills/recorda-aixo/SKILL.md": remember,
};
