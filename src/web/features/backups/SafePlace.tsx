import { useEffect, useRef, useState, type ReactNode } from "react";
import { Agent } from "../../../shared/agents.ts";
import { BackupsView } from "../../../shared/backups.ts";
import { CloudChoices, FolderLook } from "../../../shared/protection.ts";
import { api, useApi } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useFolderWay } from "../../app/folders/FolderWay.tsx";
import { useT } from "../../app/i18n/index.ts";
import { AgentAvatar, Button, Card, Spinner } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { mark, Option } from "./RestoreSteps.tsx";
import { RestoreAgent } from "./RestoreAgent.tsx";
import { safeKind, safeProgram, waitingIn, type Waiting } from "./safe-flow.ts";
import { safeMessages } from "./safe-messages.ts";
import { errorKey, folderName, programName } from "./words.ts";

export interface SafePlaceProps {
  // How the agents came, for the setup, which goes on with one of them.
  readonly onAgent?: (id: string, how: "added" | "restored") => void;
  // The place is chosen, and nothing in it waits for an answer.
  readonly onDone: () => void;
  // True when the person has agents already.
  readonly hasAgents: boolean;
}

interface Choice {
  readonly primary?: boolean;
  readonly label: string;
  readonly run: () => void;
}

// One question: a title, a few words, and the answers as buttons.
function Question({
  title,
  busy,
  error,
  choices,
  children,
}: {
  readonly title: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly choices: readonly Choice[];
  readonly children: ReactNode;
}): ReactNode {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that was pressed is gone, so the keyboard goes to the new question.
  useEffect(() => {
    heading.current?.focus();
  }, [title]);
  return (
    <Card>
      <div className="stack backups-safe">
        <h2 ref={heading} tabIndex={-1} className="page__heading">
          {title}
        </h2>
        {children}
        {error !== null && (
          <p className="backups-place__bad" role="alert">
            {error}
          </p>
        )}
        <div className="backups-actions">
          {choices.map((choice, index) => (
            <Button
              key={choice.label}
              variant={choice.primary === true ? "primary" : "secondary"}
              busy={busy && index === 0}
              disabled={busy && index > 0}
              onClick={choice.run}
            >
              {choice.label}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  );
}

// "Where should your agents live?": a cloud folder, another disk or any folder, one question at a
// time. What waits in the chosen folder, such as the agents of an old computer, comes last.
export function SafePlace({ onAgent, onDone, hasAgents }: SafePlaceProps): ReactNode {
  const t = useT(safeMessages);
  const tBackups = useT(messages);
  const way = useFolderWay();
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
  const save = (to: "home" | "places"): void => {
    void run(async () => {
      if (look === null) return;
      const said = answer === undefined ? {} : { online: answer };
      try {
        await api.post(`/api/backups/${to}`, { path: look.path, ...said }, BackupsView);
      } catch (failure) {
        // The place is there already, which is what the person wants.
        if (errorKey(failure) !== "error-already-added") throw failure;
      }
      goOn(new Set());
    });
  };

  if (asked !== null && look !== null) {
    const waiting = waitingIn(look, asked);
    if (restoring)
      return (
        <div className="stack">
          <RestoreAgent
            start={{ kind: "folder", path: look.path }}
            onRestored={(id) => {
              onAgent?.(id, "restored");
            }}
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
                void run(async () => {
                  const folders = living.map((agent) => agent.folder);
                  const body = { path: look.path, folders };
                  const [first] = await api.post("/api/backups/use", body, Agent.array());
                  if (first !== undefined) onAgent?.(first.id, "added");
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
          <p>{t("foundText")}</p>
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
        <p>{t("copiesText")}</p>
      </Question>
    );
  }

  const back: Choice = { label: t("back"), run: start };
  if (path !== null && look === null)
    return error === null ? (
      <p className="backups-looking" role="status">
        <Spinner decorative /> {t("looking")}
      </p>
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
                setAnswer(false);
              },
            },
          ]}
        >
          <p>{t("askText")}</p>
        </Question>
      );
    const copiesHere = (label: string, primary = false): Choice => ({
      label,
      primary,
      run: () => {
        save("places");
      },
    });
    const live = (label: string, primary = false): Choice => ({
      label,
      primary,
      run: () => {
        save("home");
      },
    });
    if (kind === "online") {
      const program = programName(safeProgram(look, answer), tBackups("otherProgram"));
      return (
        <Question
          {...asks}
          title={t("onlineTitle", { name })}
          choices={[live(t("keepHere"), true), copiesHere(t("onlyCopies")), back]}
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
          choices={[
            { primary: true, label: t("chooseOther"), run: start },
            copiesHere(t("sameAnyway")),
          ]}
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

  return (
    <div className="stack">
      <h2 className="page__heading">{t("question")}</h2>
      <p>{t("text")}</p>
      {/* Without the list, the person can still pick any folder. */}
      {clouds.data === undefined && clouds.error === null && <Spinner />}
      <div className="backups-options">
        {(clouds.data ?? []).map((cloud) => {
          const program = programName(cloud.program, tBackups("otherProgram"));
          return (
            <Option
              key={cloud.path}
              icon={mark("cloud")}
              title={t("cloud", { program })}
              note={`${t("cloudText", { program })} ${way(cloud.path)}`}
              onClick={() => {
                open(cloud.path);
              }}
            />
          );
        })}
        <Option
          icon={mark("folder-open")}
          title={t("other")}
          note={t("otherText")}
          onClick={() => {
            setPicking(true);
          }}
        />
      </div>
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
