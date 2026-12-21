import type { ReactNode } from "react";
import { agentColors, type AgentColor } from "../../../shared/agent-colors.ts";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, AgentTile, NewAgentTile, type IconName } from "../../app/ui/index.ts";
import { messages, type KitKey } from "./messages.ts";
import { Section, gridStyle, rowStyle } from "./Section.tsx";

interface Sample {
  readonly color: AgentColor;
  readonly icon: IconName;
  readonly name: KitKey;
}

const samples: readonly Sample[] = [
  { color: "blue", icon: "graduation-cap", name: "agentClass" },
  { color: "green", icon: "dumbbell", name: "agentGym" },
  { color: "orange", icon: "chef-hat", name: "agentRecipes" },
  { color: "pink", icon: "sparkles", name: "agentBracelets" },
  { color: "purple", icon: "receipt", name: "agentInvoices" },
  { color: "teal", icon: "activity", name: "agentPatients" },
  { color: "yellow", icon: "book", name: "agentReading" },
  { color: "red", icon: "calendar", name: "agentTrips" },
];

export function Agents(): ReactNode {
  const t = useT(messages);
  return (
    <>
      <Section title={t("avatars")}>
        <div style={rowStyle}>
          {agentColors.map((color) => (
            <AgentAvatar key={color} color={color} icon="bot" size={64} />
          ))}
        </div>
        <div style={rowStyle}>
          <AgentAvatar color="blue" icon="bot" size={32} />
          <AgentAvatar color="blue" icon="bot" size={44} />
          <AgentAvatar color="blue" icon="bot" size={64} />
        </div>
      </Section>
      <Section title={t("agents")}>
        <div style={gridStyle}>
          {samples.map((sample, index) => (
            <AgentTile
              key={sample.color}
              color={sample.color}
              icon={sample.icon}
              name={t(sample.name)}
              status={
                index === 0
                  ? t("statusUnread")
                  : index === 4
                    ? t("statusWorking")
                    : index % 2 === 0
                      ? t("statusYesterday")
                      : t("statusToday")
              }
              unread={index === 0}
              working={index === 4}
            />
          ))}
          <NewAgentTile label={t("newAgent")} />
        </div>
      </Section>
    </>
  );
}
