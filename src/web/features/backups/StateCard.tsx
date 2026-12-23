import { useState, type ReactNode } from "react";
import { Agent } from "../../../shared/agents.ts";
import { BackupsView, type BackupAgent } from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Button, Card, Disclosure, Icon, Progress, Spinner, useToast } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { GitHubConnect } from "./GitHub.tsx";
import { messages } from "./messages.ts";
import { PlaceFix, usePlaceTasks, usePlaceWords } from "./PlaceTasks.tsx";
import {
  chatsOnlyHere,
  headline,
  lastShown,
  needsFirstPlace,
  troubleOf,
  uncopied,
  type Trouble,
} from "./state.ts";
import { stateMessages } from "./state-messages.ts";
import { useAgentStatus } from "./status.ts";
import { useGitHub } from "./use-github.ts";
import { copyingNow, tones } from "./words.ts";

const namesOf = (agents: readonly BackupAgent[], language: string): string =>
  new Intl.ListFormat(language).format(agents.map((agent) => agent.name));

interface Words {
  readonly title: string;
  readonly text: string | null;
}

// What is wrong, in words that need no other part of the page.
function useTroubleWords(): (trouble: Trouble) => Words {
  const t = useT(stateMessages);
  const place = usePlaceWords();
  const status = useAgentStatus();
  return (trouble) => {
    if (trouble.kind === "agent")
      return { title: t("problem-place", { name: trouble.agent.name }), text: status(trouble.agent) };
    if (trouble.kind === "file")
      return {
        title: t("problem-place", { name: trouble.agent.name }),
        text: t(trouble.file.reason === "name" ? "file-name" : "file-too-big", { path: trouble.file.path }),
      };
    const { name, text } = place(trouble.place);
    if (trouble.place.problem !== "full" || trouble.place.kind !== "folder")
      return {
        title: trouble.place.kind === "computer" ? t("problem-here") : t("problem-place", { name }),
        text,
      };
    return {
      title: t("problem-full", { name }),
      text:
        trouble.other === null ? t("full-only") : t("full-other", { name, other: place(trouble.other).name }),
    };
  };
}

function useWords(view: BackupsView): Words {
  const t = useT(stateMessages);
  const { language } = usePreferences();
  const troubleWords = useTroubleWords();
  const trouble = troubleOf(view);
  if (trouble !== null) return troubleWords(trouble);
  const key = headline(view);
  const left = uncopied(view);
  const names = namesOf(left, language);
  const title = t(key, { names, count: left.length });
  switch (key) {
    case "state-safe":
      return { title, text: chatsOnlyHere(view) ? t("text-chats-here") : null };
    case "state-all-but":
    case "state-all-but-many":
      return { title, text: t("text-all-but", { names }) };
    case "state-none-on":
      return { title, text: t("text-none-on") };
    case "state-elsewhere":
      return { title, text: t("text-elsewhere") };
    case "state-problem":
      return { title, text: null };
    default:
      return { title, text: t(`text-${key.slice("state-".length) as PlainText}`) };
  }
}
type PlainText = Exclude<BackupsView["state"], "safe" | "problem">;

// How the backups are, at a glance.
export function StateLine({
  view,
  children,
}: {
  readonly view: BackupsView;
  // What the person can do about it.
  readonly children?: ReactNode;
}): ReactNode {
  const t = useT(stateMessages);
  const { title, text } = useWords(view);
  const last = lastShown(view, useAgo());
  const all = headline(view);
  const { tone, icon } = tones[all === "state-all-but" || all === "state-all-but-many" ? "part" : view.state];
  const copying = view.state === "copying" ? copyingNow(view) : null;
  return (
    <div className="backups-state" data-state={view.state}>
      <span className={`backups-state__icon backups-state__icon--${tone}`}>
        {view.state === "copying" ? <Spinner size={26} /> : <Icon name={icon} size={28} />}
      </span>
      <div className="backups-state__text">
        <p className="backups-state__title" role="status">
          {title}
        </p>
        {text !== null && <p className="page__note">{text}</p>}
        {last !== null && <p className="page__note">{t("lastCopy", { when: last })}</p>}
        {copying !== null && copying.total > 0 && (
          <div className="backups-state__progress">
            <Progress
              value={copying.done / copying.total}
              label={t("copyingAgent", { agent: copying.agent })}
            />
            <p className="page__note">
              {t("copyingAgent", { agent: copying.agent })}
              {" · "}
              {t("copyingProgress", { done: copying.done, total: copying.total })}
            </p>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

interface CardProps {
  readonly view: BackupsView;
  readonly onChange: (view: BackupsView) => void;
}

// Turns the copies on for the agents that have none.
function CopyThem({ view, onChange }: CardProps): ReactNode {
  const t = useT(stateMessages);
  const tBackups = useT(messages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const left = uncopied(view);
  const [first] = left;
  if (first === undefined) return null;
  const copy = async (): Promise<void> => {
    setBusy(true);
    try {
      for (const { id } of left)
        await api.patch(`/api/agents/${encodeURIComponent(id)}`, { backup: true }, Agent);
    } catch {
      toast.show("error", tBackups("failed"));
    }
    // Also after a failure: some of them may be on.
    await api.get("/api/backups", BackupsView).then(onChange, () => undefined);
    setBusy(false);
  };
  return (
    <div className="actions backups-actions">
      <Button size="sm" icon="shield" busy={busy} onClick={() => void copy()}>
        {headline(view) === "state-none-on"
          ? t("copy-all")
          : left.length === 1
            ? t("copy-one", { names: first.name })
            : t("copy-many")}
      </Button>
    </div>
  );
}

// The buttons for what is wrong, so nobody has to look for them further down.
function Fix({ onChange, trouble }: Omit<CardProps, "view"> & { readonly trouble: Trouble }): ReactNode {
  const t = useT(stateMessages);
  const tasks = usePlaceTasks(onChange);
  const placeWords = usePlaceWords();
  const github = useGitHub();
  if (trouble.kind === "agent")
    // A folder that the Mac keeps closed is whole: a restore would bring an older copy.
    return trouble.agent.problem === "inside-place" || trouble.agent.problem === "not-allowed" ? null : (
      <div className="actions backups-actions">
        <Link to="/settings/backups/restore" className="ui-button ui-button--primary ui-button--sm">
          <Icon name="history" size={18} />
          <span className="ui-button__text">{t("restore", { name: trouble.agent.name })}</span>
        </Link>
      </div>
    );
  const place = trouble.kind === "place" ? trouble.place : null;
  const other = trouble.kind === "place" ? trouble.other : null;
  const folder = place === null || place.kind === "folder";
  return (
    <div className="stack">
      <div className="actions backups-actions">
        {place !== null && (
          <PlaceFix main key={place.id} place={place} onChange={onChange} onSignIn={github.connect} />
        )}
        {folder && (
          <Button size="sm" icon="folder-plus" busy={tasks.adding} onClick={tasks.pick}>
            {t("otherPlace")}
          </Button>
        )}
        {/* Only when every agent has a good copy elsewhere. */}
        {folder && place !== null && other !== null && (
          <Button
            size="sm"
            busy={tasks.leaving.includes(place.id)}
            onClick={() => {
              tasks.remove(place);
            }}
          >
            {t("stopHere", { name: placeWords(place).name })}
          </Button>
        )}
      </div>
      {tasks.error}
      {tasks.dialogs}
    </div>
  );
}

// The first place: a folder, or GitHub behind one line.
function FirstPlace({ onChange }: Omit<CardProps, "view">): ReactNode {
  const t = useT(stateMessages);
  const tasks = usePlaceTasks(onChange);
  const github = useGitHub();
  const online = github.status !== undefined && github.status.state !== "not-ready";
  return (
    <div className="stack">
      <div className="actions backups-actions">
        <Button variant="primary" icon="folder-plus" busy={tasks.adding} onClick={tasks.pick}>
          {t("firstPlace")}
        </Button>
      </div>
      {tasks.error}
      <p className="page__note">{t("goodPlaces")}</p>
      {online && (
        <Disclosure label={t("orGitHub")} open={github.status.state !== "idle"}>
          <GitHubConnect login={github} />
        </Disclosure>
      )}
      {tasks.dialogs}
    </div>
  );
}

export function StateCard({ view, onChange }: CardProps): ReactNode {
  const trouble = troubleOf(view);
  const some = ["state-all-but", "state-all-but-many", "state-none-on"].includes(headline(view));
  return (
    <Card>
      <StateLine view={view}>
        {trouble !== null && <Fix onChange={onChange} trouble={trouble} />}
        {needsFirstPlace(view) && <FirstPlace onChange={onChange} />}
        {some && <CopyThem view={view} onChange={onChange} />}
      </StateLine>
    </Card>
  );
}
