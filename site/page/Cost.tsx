import type { ReactNode } from "react";
import type { TextKey } from "../texts/index.ts";
import { useSite } from "./site.tsx";

const choices = [
  ["costClaude", "costClaudeText"],
  ["costChatgpt", "costChatgptText"],
  ["costAntigravity", "costAntigravityText"],
  ["costPi", "costPiText"],
] as const satisfies readonly (readonly [TextKey, TextKey])[];

export function Cost(): ReactNode {
  const { t } = useSite();
  return (
    <section className="cost" id="cost">
      <div className="cost__words">
        <h2>{t("costTitle")}</h2>
        <p className="cost__free">{t("costFree")}</p>
        <p className="lead">{t("costFreeText")}</p>
      </div>
      <div>
        <dl className="choices">
          {choices.map(([name, text]) => (
            <div key={name}>
              <dt>{t(name)}</dt>
              <dd>{t(text)}</dd>
            </div>
          ))}
        </dl>
        <p className="cost__change">{t("costChange")}</p>
        <p className="small">{t("costNames")}</p>
      </div>
    </section>
  );
}
