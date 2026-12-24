import { Play } from "lucide-react";
import type { ReactNode } from "react";
import { useSite } from "./site.tsx";
import { Video } from "./Video.tsx";

export function Hero(): ReactNode {
  const { t } = useSite();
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
            {t("heroInstall")}
          </a>
          <a className="button button--quiet" href="#video" data-video-play="">
            <Play size={18} fill="currentColor" aria-hidden="true" />
            {t("heroVideo")}
          </a>
        </p>
      </div>
      <Video />
      <p className="hero__note">{t("heroNote")}</p>
    </section>
  );
}
