import type { HealthProblem } from "../../app/feature.ts";
import { text } from "../../app/i18n/define.ts";
import { messages } from "./messages.ts";
import { useStatusOnly } from "./use-status.ts";

const healthy: readonly HealthProblem[] = [];
const broken: readonly HealthProblem[] = [
  {
    id: "remote",
    area: "devices",
    title: text(messages, "healthTitle"),
    text: text(messages, "healthText"),
    action: text(messages, "healthFix"),
    to: "/connect",
  },
];

// Broken only when it worked before: the server remembers that.
export function useRemoteHealth(): readonly HealthProblem[] {
  const { status } = useStatusOnly();
  return status?.broken === true ? broken : healthy;
}
