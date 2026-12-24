import { Play } from "lucide-react";
import type { ReactNode } from "react";
import { useSite } from "./site.tsx";

// The app in one minute, with its words on the screen and no sound. Nothing loads before the visitor
// plays it. With no script, the controls of the browser play it.
export function Video(): ReactNode {
  const { t, video } = useSite();
  return (
    <div className="video" id="video">
      <video
        src={video.film}
        poster={video.poster}
        width={1920}
        height={1080}
        preload="none"
        aria-label={t("videoLabel")}
        tabIndex={-1}
        controls
        playsInline
      />
      <button className="video__play" type="button" data-video-play="" aria-label={t("heroVideo")} hidden>
        <span>
          <Play size={44} fill="currentColor" aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}
