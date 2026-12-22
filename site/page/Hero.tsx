import { ArrowDown } from "lucide-react";
import type { ReactNode } from "react";
import { Scene } from "./Scene.tsx";
import { useSite } from "./site.tsx";

export function Hero(): ReactNode {
  const { release, t } = useSite();
  return (
    <section className="hero">
      <div className="hero__words">
        <h1>
          {t("heroTitle")}{" "}
          <span className="hero__line">
            <span className="hero__strong">{t("heroTitleStrong")}</span>
          </span>
        </h1>
        <p className="hero__lead">{t("heroLead")}</p>
        <p className="hero__actions">
          <a className="button" href="#install">
            {t(release === null ? "heroSoon" : "heroInstall")}
          </a>
          <a className="button button--quiet" href="#examples">
            {t("heroExamples")}
            <ArrowDown size={18} aria-hidden="true" />
          </a>
        </p>
        <p className="hero__note">{t("heroNote")}</p>
      </div>
      <Scene />
    </section>
  );
}
