import { Check, FileText, GraduationCap, RotateCcw, Send, SkipForward } from "lucide-react";
import type { ReactNode } from "react";
import { RomeSheet } from "./RomeSheet.tsx";
import { useSite } from "./site.tsx";

// The living scene of the first screen. Each part with `data-at` comes in at that moment (in
// milliseconds) when the script plays the scene. With no script, everything shows at once.
export function Scene(): ReactNode {
  const { t } = useSite();
  const steps = [
    { text: t("sceneStep1"), at: 2700 },
    { text: t("sceneStep2"), at: 3700 },
    { text: t("sceneStep3"), at: 4700 },
  ];
  return (
    <div className="scene-frame">
      <div className="scene" role="img" aria-label={t("sceneLabel")} data-scene="">
        <div className="computer">
          <div className="computer__screen">
            <div className="computer__bar">
              <i />
              <i />
              <i />
            </div>
            <div className="computer__body">
              <div className="computer__agent">
                <span className="avatar">
                  <GraduationCap size={22} />
                </span>
                <strong>{t("sceneAgent")}</strong>
              </div>
              <ul className="steps">
                {steps.map(({ text, at }) => (
                  <li key={at} data-at={at}>
                    <span className="steps__check">
                      <Check size={14} strokeWidth={3} />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="scene__caption">{t("sceneComputer")}</p>
        </div>
        <div className="scene__paper" data-at={5500}>
          <RomeSheet />
        </div>
        <div className="handset">
          <div className="handset__screen">
            <div className="handset__top">
              <span className="avatar avatar--small">
                <GraduationCap size={16} />
              </span>
              <strong>{t("sceneAgent")}</strong>
            </div>
            <div className="handset__chat">
              <p className="bubble bubble--me" data-at={900}>
                {t("sceneAsk")}
              </p>
              <span className="typing" data-at={1900} data-until={6300}>
                <i />
                <i />
                <i />
              </span>
              <p className="bubble" data-at={6500}>
                {t("sceneAnswer")}
              </p>
              <span className="file" data-at={7200}>
                <FileText size={18} />
                {t("sceneFile")}
              </span>
            </div>
            <div className="handset__write">
              <span>{t("sceneWrite")}</span>
              <b>
                <Send size={14} />
              </b>
            </div>
          </div>
        </div>
        <p className="scene__caption scene__caption--phone">{t("sceneYou")}</p>
      </div>
      <button className="scene__control" type="button" data-scene-control="" hidden>
        <span data-when="playing">
          <SkipForward size={15} aria-hidden="true" /> {t("scenePause")}
        </span>
        <span data-when="still">
          <RotateCcw size={15} aria-hidden="true" /> {t("sceneAgain")}
        </span>
      </button>
    </div>
  );
}
