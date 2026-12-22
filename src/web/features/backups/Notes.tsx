import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Agent } from "../../../shared/agents.ts";
import { backupsChanged, BackupsView } from "../../../shared/backups.ts";
import { FolderAbout } from "../../../shared/protection.ts";
import { api } from "../../app/api.ts";
import { useEvent } from "../../app/events.tsx";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Link } from "../../app/router.tsx";
import { Button, Icon } from "../../app/ui/index.ts";
import { useBackups } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { useAgentStatus } from "./status.ts";
import { errorKey, folderKey, folderName, programName } from "./words.ts";

// How the backup of one agent is, for its settings.
export function BackupNote({ agent }: { readonly agent: Agent }): ReactNode {
  const t = useT(messages);
  const status = useAgentStatus();
  const mine = useBackups().view?.agents.find((each) => each.id === agent.id);
  if (mine === undefined) return null;
  return (
    <div className="stack">
      <p className="page__note">{status(mine)}</p>
      <Link to="/settings/backups" className="agent-page__back">
        {t("seeBackups")}
        <Icon name="chevron-right" size={18} />
      </Link>
    </div>
  );
}

// What protects an agent that lives in this folder, before the person puts one there. With nothing,
// one button to fix it.
export function FolderNote({ folder }: { readonly folder: string }): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const [found, setFound] = useState<{ readonly folder: string; readonly about: FolderAbout } | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    api.get(`/api/backups/about?path=${encodeURIComponent(folder)}`, FolderAbout).then(
      (about) => {
        if (current) setFound({ folder, about });
      },
      // The folder can still get an agent. The backups page tells the rest.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [folder, version]);
  useEvent(
    backupsChanged,
    useCallback(() => {
      setVersion((value) => value + 1);
    }, []),
  );
  const change = async (work: Promise<BackupsView>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await work;
      setVersion((value) => value + 1);
    } catch (failure) {
      setError(t(errorKey(failure)));
    }
    setBusy(false);
  };
  // Words about another folder would be wrong for this one.
  if (found?.folder !== folder) return null;
  const { about } = found;
  const key = folderKey(about);
  const bare = key === "folder-none" || key === "folder-off";
  const places = about.copies.map((place) =>
    place.kind === "github" ? tGitHub("name") : folderName(place.path),
  );
  return (
    <div className="backups-note" data-protection={about.protection.by}>
      <Icon name={bare || key === "folder-same-disk" ? "info" : "shield"} size={22} />
      <div className="stack">
        <p role="status">
          {t(key, {
            place: places.join(", "),
            program: programName(about.protection.program, t("otherProgram")),
          })}
        </p>
        {error !== null && (
          <p className="backups-place__bad" role="alert">
            {error}
          </p>
        )}
        {bare && (
          <div>
            <Button
              size="sm"
              icon={key === "folder-off" ? "shield" : "folder-plus"}
              busy={busy}
              onClick={() => {
                if (key === "folder-off")
                  void change(api.patch("/api/backups", { enabled: true }, BackupsView));
                else setPicking(true);
              }}
            >
              {t(key === "folder-off" ? "turnOn" : "choosePlace")}
            </Button>
          </div>
        )}
      </div>
      {/* Outside the form that this note may sit in: the picker has a form of its own. Inside the
          shell, so in the first-run setup it has the sizes of the setup. */}
      {createPortal(
        <FolderPickerDialog
          open={picking}
          start={null}
          title={t("pickTitle")}
          onClose={() => {
            setPicking(false);
          }}
          onPick={(path) => {
            setPicking(false);
            void change(api.post("/api/backups/places", { path }, BackupsView));
          }}
        />,
        document.querySelector(".shell") ?? document.body,
      )}
    </div>
  );
}
