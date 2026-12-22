import { CircleQuestionMark, Code, Files, House, KeyRound, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { links } from "../config.ts";
import type { TextKey } from "../texts/index.ts";
import { Outside, useSite } from "./site.tsx";

const promises = [
  { icon: House, name: "trustHome", text: "trustHomeText" },
  { icon: KeyRound, name: "trustPassword", text: "trustPasswordText" },
  { icon: Files, name: "trustCopies", text: "trustCopiesText" },
] as const satisfies readonly { icon: LucideIcon; name: TextKey; text: TextKey }[];

const honest = [
  ["honest1", "honest1Text"],
  ["honest2", "honest2Text"],
  ["honest3", "honest3Text"],
  ["honest4", "honest4Text"],
] as const;

export function Trust(): ReactNode {
  const { t } = useSite();
  return (
    <section className="trust" id="trust">
      <div className="trust__inner">
        <h2>{t("trustTitle")}</h2>
        <p className="lead">{t("trustLead")}</p>
        <div className="trust__good">
          <h3 className="hidden">{t("trustGood")}</h3>
          <ul className="promises">
            {promises.map(({ icon: Icon, name, text }) => (
              <li key={name}>
                <Icon size={26} aria-hidden="true" />
                <strong>{t(name)}</strong>
                <p>{t(text)}</p>
              </li>
            ))}
            <li>
              <Code size={26} aria-hidden="true" />
              <strong>{t("trustOpen")}</strong>
              <p>
                {t("trustOpenText")} <Outside href={links.repository}>{t("trustOpenLink")}</Outside>
              </p>
            </li>
          </ul>
          <AskFirst />
        </div>
        <div className="honest">
          <h3>{t("honestTitle")}</h3>
          <ul>
            {honest.map(([name, text]) => (
              <li key={name}>
                <strong>{t(name)}</strong> {t(text)}
              </li>
            ))}
          </ul>
          <p className="honest__maker">
            {t("maker")} <Outside href={links.maker}>{t("makerLink")}</Outside>
          </p>
        </div>
      </div>
    </section>
  );
}

// The question of the app, to try. The script shows the buttons, because without it they do nothing.
function AskFirst(): ReactNode {
  const { t } = useSite();
  return (
    <div className="ask">
      <strong className="ask__title">{t("trustAsk")}</strong>
      <p>
        {t("trustAskText")}{" "}
        <span data-ask-try="" hidden>
          {t("trustAskTry")}
        </span>
      </p>
      <div className="ask__card tint-blue" data-ask="">
        <div data-ask-part="question">
          <p className="ask__question">
            <CircleQuestionMark size={24} aria-hidden="true" />
            {t("askTitle")}
          </p>
          <p className="ask__what">{t("askWhat")}</p>
          <p className="ask__buttons" data-ask-try="" hidden>
            <button className="button button--small" type="button" data-answer="yes">
              {t("askYes")}
            </button>
            <button className="button button--small button--quiet" type="button" data-answer="no">
              {t("askNo")}
            </button>
          </p>
        </div>
        <div className="ask__done" data-ask-part="done" hidden>
          <p id="ask-yes" data-said="yes">
            {t("askYesDone")}
          </p>
          <p id="ask-no" data-said="no">
            {t("askNoDone")}
          </p>
          <button className="link" type="button" data-answer="again">
            {t("askAgain")}
          </button>
        </div>
      </div>
    </div>
  );
}
