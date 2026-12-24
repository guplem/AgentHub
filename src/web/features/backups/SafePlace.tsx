import { onMac } from "../../app/folders/friendly-path.ts";
import { useRef, useState, type ReactNode } from "react";
import { BackupsView } from "../../../shared/backups.ts";
import { CloudChoices, FolderLook, UsedAgents } from "../../../shared/protection.ts";
import { api, useApi } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useFolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Button, Loading, Spinner, StepTitle, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { PlaceMark } from "./PlaceMark.tsx";
import { Question, type Choice } from "./Question.tsx";
import { mark, Option } from "./RestoreSteps.tsx";
import { RestoreAgent } from "./RestoreAgent.tsx";
import { safeKind, safeProgram, waitingIn, type Waiting } from "./safe-flow.ts";
import { safeMessages } from "./safe-messages.ts";
import { errorKey, folderName, programName } from "./words.ts";

export interface SafePlaceProps {
  // How the agents came, for the setup, which goes on with one of them.
  readonly onAgent?: (id: string, how: "added" | "restored") => void;
  // The choice is saved, and this is what it changed. More questions about the folder may come.
  readonly onSaved?: (view: BackupsView | null) => void;
  // The place is chosen, and nothing in it waits for an answer.
  readonly onDone: () => void;
  // True when the person has agents already.
  readonly hasAgents: boolean;
  // What the page is about. The setup asks about the backups, and the settings about the folder of the
  // agents: the answers are the same.
  readonly about: "backups" | "home";
  // The way out of the first question, such as "Not now".
  readonly later?: ReactNode;
}

// Where the backups go, and with a cloud folder also the agents: a cloud folder, another disk or any folder, one question at a
// time. What waits in the chosen folder, such as the agents of an old computer, comes last.
export function SafePlace({ onAgent, onSaved, onDone, hasAgents, about, later }: SafePlaceProps): ReactNode {
  const t = useT(safeMessages);
  const tBackups = useT(messages);
  const way = useFolderWay();
  const toast = useToast();
  const clouds = useApi("/api/backups/choices", CloudChoices);
  const [picking, setPicking] = useState(false);
  // The folder that the page looks at, and what it found.
  const [path, setPath] = useState<string | null>(null);
  const [look, setLook] = useState<FolderLook | null>(null);
  const [answer, setAnswer] = useState<boolean | undefined>(undefined);
  const [onlyDisk, setOnlyDisk] = useState(false);
  // Null until the choice is saved. Then what the person was asked about the folder.
  const [asked, setAsked] = useState<ReadonlySet<Waiting> | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const looking = useRef(0);

  const start = (): void => {
    looking.current += 1;
    setPath(null);
    setLook(null);
    setAnswer(undefined);
    setOnlyDisk(false);
    setError(null);
  };
  const open = (folder: string): void => {
    start();
    setPath(folder);
    const mine = looking.current;
    api.get(`/api/backups/look?path=${encodeURIComponent(folder)}`, FolderLook).then(
      (found) => {
        if (looking.current === mine) setLook(found);
      },
      (failure: unknown) => {
        if (looking.current !== mine) return;
        const key = errorKey(failure);
        setError(key === "failed" ? t("lookFailed") : tBackups(key));
      },
    );
  };
  const goOn = (now: ReadonlySet<Waiting>): void => {
    setRestoring(false);
    setError(null);
    if (look !== null && waitingIn(look, now) !== null) setAsked(now);
    else onDone();
  };
  const run = async (work: () => Promise<void>): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      const key = errorKey(failure);
      setError(key === "failed" ? t("saveFailed") : tBackups(key));
    }
    setBusy(false);
  };
  const save = (to: "home" | "places"): Promise<void> =>
    run(async () => {
      if (look === null) return;
      let saved: BackupsView | null = null;
      const said = answer === undefined ? {} : { online: answer };
      try {
        const copies = to === "places" ? { onlyCopies: true } : {};
        saved = await api.post(`/api/backups/${to}`, { path: look.path, ...said, ...copies }, BackupsView);
      } catch (failure) {
        // The place is there already, which is what the person wants.
        if (to === "home" || errorKey(failure) !== "error-already-added") throw failure;
      }
      onSaved?.(saved);
      goOn(new Set());
    });

  if (asked !== null && look !== null) {
    const waiting = waitingIn(look, asked);
    if (restoring)
      return (
        <div className="stack">
          <RestoreAgent
            start={{ kind: "folder", path: look.path }}
            {...(onAgent === undefined
              ? {}
              : {
                  onRestored: (id: string) => {
                    onAgent(id, "restored");
                    goOn(new Set<Waiting>(["agents", "copies"]));
                  },
                })}
          />
          <div>
            <Button
              onClick={() => {
                goOn(new Set<Waiting>(["agents", "copies"]));
              }}
            >
              {t("restoreDone")}
            </Button>
          </div>
        </div>
      );
    const { living, copies } = look;
    if (waiting === "agents")
      return (
        <Question
          title={living.length === 1 ? t("foundOne") : t("foundMany", { count: living.length })}
          busy={busy}
          error={error}
          choices={[
            {
              primary: true,
              label: t(living.length === 1 ? "useOne" : "useMany"),
              run: () => {
                return run(async () => {
                  const folders = living.map((agent) => agent.folder);
                  const body = { path: look.path, folders };
                  const used = await api.post("/api/backups/use", body, UsedAgents);
                  const [first] = used.agents;
                  if (first !== undefined) onAgent?.(first.id, "added");
                  if (used.chatsOnTheWay) toast.show("info", t("chatsOnTheWay"));
                  goOn(new Set<Waiting>(["agents"]));
                });
              },
            },
            {
              label: t("notNow"),
              run: () => {
                goOn(new Set<Waiting>(["agents"]));
              },
            },
          ]}
        >
          <p>{t(living.length === 1 ? "foundTextOne" : "foundTextMany")}</p>
          <ul className="backups-found">
            {living.map((agent) => (
              <li key={agent.folder}>
                <AgentAvatar color={agent.color} icon={agent.icon} />
                {agent.name}
              </li>
            ))}
          </ul>
        </Question>
      );
    return (
      <Question
        title={copies === 1 ? t("copiesOne") : t("copiesMany", { count: copies })}
        busy={busy}
        error={error}
        choices={[
          {
            primary: true,
            label: t("restore"),
            run: () => {
              setRestoring(true);
            },
          },
          {
            label: t("notNow"),
            run: () => {
              goOn(new Set<Waiting>(["agents", "copies"]));
            },
          },
        ]}
      >
        <p>{t(copies === 1 ? "copiesTextOne" : "copiesTextMany")}</p>
      </Question>
    );
  }

  const back: Choice = { label: t("back"), run: start, back: true };
  if (path !== null && look === null)
    return error === null ? (
      <div className="stack">
        <StepTitle>{t("looking")}</StepTitle>
        <Spinner />
        <Button variant="ghost" icon="chevron-left" onClick={start}>
          {t("back")}
        </Button>
      </div>
    ) : (
      <Question
        title={folderName(path)}
        busy={false}
        error={error}
        choices={[
          {
            primary: true,
            label: t("retry"),
            run: () => {
              open(path);
            },
          },
          back,
        ]}
      >
        {null}
      </Question>
    );

  if (look !== null) {
    const name = folderName(look.path);
    const kind = safeKind(look, answer);
    const asks = { busy, error };
    if (kind === "ask")
      return (
        <Question
          {...asks}
          title={t("askTitle", { name })}
          choices={[
            {
              label: t("askYes"),
              run: () => {
                setAnswer(true);
              },
            },
            {
              label: t("askNo"),
              run: () => {
                return run(async () => {
                  // Taking back an earlier "yes" counts at once: agents there would look safe.
                  if (look.online !== null)
                    await api.post("/api/backups/not-online", { path: look.path }, BackupsView);
                  setAnswer(false);
                });
              },
            },
            back,
          ]}
        >
          {/* On a Mac, Agent Hub sees by itself whether iCloud keeps a folder. */}
          <p>{t(onMac(look.path) ? "askTextMac" : "askText")}</p>
        </Question>
      );
    const copiesHere = (label: string, primary = false): Choice => ({
      label,
      primary,
      run: () => save("places"),
    });
    const live = (label: string, primary = false): Choice => ({
      label,
      primary,
      run: () => save("home"),
    });
    if (kind === "online") {
      const program = programName(safeProgram(look, answer), tBackups("otherProgram"));
      return (
        <Question
          {...asks}
          title={t(hasAgents ? "onlineTitleNew" : "onlineTitle", { name })}
          choices={[live(t(hasAgents ? "keepHereNew" : "keepHere"), true), copiesHere(t("onlyCopies")), back]}
        >
          <p>{t("onlineText", { program })}</p>
          {hasAgents && <p className="page__note">{t("onlineStay")}</p>}
        </Question>
      );
    }
    if (kind === "same-disk")
      return (
        <Question
          {...asks}
          title={t("sameTitle")}
          choices={[{ primary: true, label: t("chooseOther"), run: start }, copiesHere(t("sameAnyway"))]}
        >
          <p>{t("sameText")}</p>
        </Question>
      );
    if (onlyDisk)
      return (
        <Question
          {...asks}
          title={t("onlyTitle")}
          choices={[copiesHere(t("onlyCopiesInstead"), true), live(t("onlyAnyway")), back]}
        >
          <p>{t("onlyText", { name })}</p>
        </Question>
      );
    return (
      <Question
        {...asks}
        title={t("diskTitle", { name })}
        choices={[
          copiesHere(t("keepCopies"), true),
          {
            label: t("liveThere"),
            run: () => {
              setOnlyDisk(true);
            },
          },
          back,
        ]}
      >
        <p>{t("diskText")}</p>
      </Question>
    );
  }

  // All the answers come at once, so none moves under the finger. Without the list, the person can still
  // pick any folder.
  if (clouds.data === undefined && clouds.error === null) return <Loading what="clouds" />;
  // Two folders of one program differ only by their place.
  const twice = (program: string): boolean =>
    (clouds.data ?? []).filter((cloud) => cloud.program === program).length > 1;
  // With no cloud folder, this is the only answer, and no "other" one.
  const alone = (clouds.data ?? []).length === 0;
  return (
    <div className="stack">
      <StepTitle>{t(about === "home" ? "homeQuestion" : "question")}</StepTitle>
      <p>{t(about === "home" ? "homeText" : "text")}</p>
      <div className="backups-options">
        {(clouds.data ?? []).map((cloud) => {
          const program = programName(cloud.program, tBackups("otherProgram"));
          return (
            <Option
              key={cloud.path}
              icon={
                <PlaceMark service={cloud.program} icon="cloud" beside={programName(cloud.program, "")} />
              }
              title={t("cloud", { program })}
              note={twice(cloud.program) ? way(cloud.path) : t("cloudText")}
              onClick={() => {
                open(cloud.path);
              }}
            />
          );
        })}
        <Option
          icon={mark("folder-open")}
          title={t(alone ? "alone" : "other")}
          note={t(alone ? "aloneText" : "otherText")}
          onClick={() => {
            setPicking(true);
          }}
        />
      </div>
      {later}
      <FolderPickerDialog
        open={picking}
        start={null}
        title={t("pick")}
        onClose={() => {
          setPicking(false);
        }}
        onPick={(folder) => {
          setPicking(false);
          open(folder);
        }}
      />
    </div>
  );
}
