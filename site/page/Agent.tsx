import { Brain, FileText } from "lucide-react";
import type { ReactNode } from "react";
import type { TextKey } from "../texts/index.ts";
import { useSite } from "./site.tsx";

const parts = [
  { id: "brain", name: "agentBrain", text: "agentBrainText" },
  { id: "folder", name: "agentFolder", text: "agentFolderText" },
  { id: "memory", name: "agentMemory", text: "agentMemoryText" },
  { id: "skills", name: "agentSkills", text: "agentSkillsText" },
  { id: "results", name: "agentResults", text: "agentResultsText" },
] as const satisfies readonly { id: string; name: TextKey; text: TextKey }[];

// One drawing and its five parts. The script lights each part in turn, and the one that a visitor
// points at or taps.
export function Agent(): ReactNode {
  const { t } = useSite();
  return (
    <section className="agent" id="agent">
      <div className="agent__words">
        <h2>{t("agentTitle")}</h2>
        <p className="lead">{t("agentLead")}</p>
        <ul className="parts" data-parts="">
          {parts.map(({ id, name, text }) => (
            <li key={id} data-part={id}>
              <strong>{t(name)}</strong>
              <span>{t(text)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="anatomy" aria-hidden="true" data-reveal="">
        <div className="anatomy__brain" data-drawn="brain">
          <Brain size={44} strokeWidth={1.6} />
        </div>
        <div className="anatomy__link">
          <i />
          <i />
          <i />
        </div>
        <div className="anatomy__folder">
          <div className="anatomy__back" data-drawn="folder" />
          <div className="slip slip--memory" data-drawn="memory">
            <b>{t("agentMemory")}</b>
            <span>{t("slipMemory1")}</span>
            <span>{t("slipMemory2")}</span>
          </div>
          <div className="slip slip--skills" data-drawn="skills">
            <b>{t("agentSkills")}</b>
            <span>{t("slipSkills1")}</span>
            <span>{t("slipSkills2")}</span>
          </div>
          <div className="slip slip--results" data-drawn="results">
            <b>{t("agentResults")}</b>
            <span className="slip__file">
              <FileText size={16} />
              {t("slipResults1")}
            </span>
          </div>
          <div className="anatomy__front" data-drawn="folder">
            <span>{t("sceneAgent")}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
