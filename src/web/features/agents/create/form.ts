import { z } from "zod";
import { AgentColor } from "../../../../shared/agent-colors.ts";
import { AgentIcon, AgentTemplateView } from "../../../../shared/agents.ts";

// What the person chose and wrote, in all the steps.
export const CreateForm = z.object({
  name: z.string(),
  purpose: z.string(),
  color: AgentColor,
  icon: AgentIcon,
  // The ready-made agent that the person starts from.
  template: AgentTemplateView.nullable(),
  wroteOwn: z.boolean(),
  // The place that the person picked. Null takes the usual one.
  parent: z.string().nullable(),
});
export type CreateForm = z.infer<typeof CreateForm>;
export const emptyForm: CreateForm = {
  name: "",
  purpose: "",
  color: "blue",
  icon: "bot",
  template: null,
  wroteOwn: false,
  parent: null,
};
