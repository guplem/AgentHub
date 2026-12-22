import type { ReactNode } from "react";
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
      <svg className="rome__picture" viewBox="0 0 240 84" aria-hidden="true">
        <rect width="240" height="84" rx="8" fill="#fde7d1" />
        <circle cx="196" cy="24" r="12" fill="#f0a458" />
        <path d="M0 66c40-16 70-12 110-4s80 4 130-8v30H0z" fill="#d9c08f" />
        <path
          fill="#c4683a"
          fillRule="evenodd"
          d="M14 24H168V32H164V72H14ZM22 72V54a11 11 0 0 1 22 0V72ZM52 72V54a11 11 0 0 1 22 0V72ZM82 72V54a11 11 0 0 1 22 0V72ZM112 72V54a11 11 0 0 1 22 0V72ZM141 72V54a8 8 0 0 1 16 0V72Z"
        />
        <path d="M12 21H170V26H12Z" fill="#9a4a0b" />
        <g fill="#5a3a1c">
          <path d="M184 58h26l-3 10h-20z" />
          <circle cx="191" cy="71" r="5" />
          <circle cx="204" cy="71" r="5" />
          <circle cx="192" cy="54" r="4" fill="#0f766e" />
          <circle cx="201" cy="54" r="4" fill="#0f766e" />
        </g>
      </svg>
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
