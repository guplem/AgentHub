import instructions from "./instructions.md" with { type: "text" };
import { memory } from "./memory.ts";
import meet from "./skills/conocerme.md" with { type: "text" };
import plan from "./skills/planificar-mi-semana.md" with { type: "text" };
import remember from "./skills/recuerda-esto.md" with { type: "text" };

export const es = {
  "AGENTS.md": instructions,
  ...memory,
  "skills/conocerme/SKILL.md": meet,
  "skills/planificar-mi-semana/SKILL.md": plan,
  "skills/recuerda-esto/SKILL.md": remember,
};
