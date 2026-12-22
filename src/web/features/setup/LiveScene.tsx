import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Icon } from "../../app/ui/index.ts";
import { sceneMessages } from "./scene-messages.ts";
import { firstWait, sceneOf, type Scene } from "./scenes.ts";
import "./scene.css";

// How long each example stays, with the time that it needs to play.
const turnMs = 10_000;

const at = (ms: number): CSSProperties => ({ "--at": `${String(ms)}ms` }) as CSSProperties;

function Sheet({ scene }: { readonly scene: Scene }): ReactNode {
  const t = useT(sceneMessages);
  const rows = ([1, 2, 3] as const).map((row) => t(`${scene.id}Row${row}`));
  return (
    <div className={`scene__sheet scene__sheet--${scene.id} scene__in`} style={at(3400)}>
      <p className="scene__sheet-title">
        <Icon name="file" size={18} />
        {t(`${scene.id}Sheet`)}
      </p>
      <ol>
        {rows.map((row) => (
          <li key={row}>{row}</li>
        ))}
      </ol>
    </div>
  );
}

// One example. With reduced motion it stands whole and still.
function Play({ scene }: { readonly scene: Scene }): ReactNode {
  const t = useT(sceneMessages);
  const style = {
    "--scene-bg": `var(--agent-${scene.color}-bg)`,
    "--scene-ink": `var(--agent-${scene.color}-ink)`,
  } as CSSProperties;
  return (
    <div className="scene" role="img" aria-label={t(`${scene.id}Label`)} data-scene={scene.id} style={style}>
      <div className="scene__chat">
        <p className="scene__who">
          <AgentAvatar color={scene.color} icon={scene.icon} />
          <strong>{t(`${scene.id}Name`)}</strong>
        </p>
        <p className="scene__bubble scene__bubble--me scene__in" style={at(500)}>
          {t(`${scene.id}Ask`)}
        </p>
        <div className="scene__answer">
          <span className="scene__typing" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <p className="scene__bubble scene__in" style={at(2700)}>
            {t(`${scene.id}Answer`)}
          </p>
        </div>
      </div>
      <Sheet scene={scene} />
    </div>
  );
}

// The first example, once. It then stays as it is.
export function OneScene(): ReactNode {
  return <Play scene={sceneOf(0)} />;
}

// The examples in turn, for a wait. With reduced motion only one shows.
export function SceneTurns(): ReactNode {
  const t = useT(sceneMessages);
  const [turn, setTurn] = useState(firstWait);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setTurn((before) => before + 1);
    }, turnMs);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return (
    <div className="scene-turns">
      <p>{t("meanwhile")}</p>
      <Play key={turn} scene={sceneOf(turn)} />
    </div>
  );
}
