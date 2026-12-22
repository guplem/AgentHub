import type { ReactNode } from "react";
import { RomePicture } from "./RomePicture.tsx";
import { useSite } from "./site.tsx";

// The worksheet that the agent of the first screen makes: paper, so it stays light in both themes.
export function RomeSheet(): ReactNode {
  const { t } = useSite();
  return (
    <div className="paper rome">
      <div className="rome__head">
        <strong>{t("sceneFile")}</strong>
        <span>{t("scenePaperClass")}</span>
      </div>
      <RomePicture />
      <p>{t("scenePaperIntro")}</p>
      <ol>
        <li>{t("scenePaperQ1")}</li>
        <li>
          {t("scenePaperQ2")}
          <i className="rome__line" />
          <i className="rome__line" />
        </li>
      </ol>
    </div>
  );
}
