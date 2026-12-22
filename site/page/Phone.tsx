import { GraduationCap, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { HomeScene } from "./HomeScene.tsx";
import { useSite } from "./site.tsx";

export function Phone(): ReactNode {
  const { t } = useSite();
  return (
    <section className="phone" id="phone">
      <div className="phone__words">
        <h2>{t("phoneTitle")}</h2>
        <p className="lead">{t("phoneLead")}</p>
        <ul className="plain">
          <li>{t("phoneNeed1")}</li>
          <li>{t("phoneNeed2")}</li>
          <li>{t("phoneNeed3")}</li>
        </ul>
      </div>
      <figure className="away" data-reveal="">
        <HomeScene />
        <span className="away__private">
          <Lock size={14} aria-hidden="true" />
          {t("phonePrivate")}
        </span>
        <div className="away__notice">
          <span className="avatar avatar--small">
            <GraduationCap size={16} aria-hidden="true" />
          </span>
          {t("phoneNotice")}
        </div>
        <figcaption>
          <span>{t("phoneComputer")}</span>
          <span>{t("phonePhone")}</span>
        </figcaption>
      </figure>
    </section>
  );
}
