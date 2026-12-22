import { useState, type ReactNode } from "react";
import { BackupsView, type BackupPlace } from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, useToast } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { errorKey, folderName, githubKey, lastAt, placeKey, programName } from "./words.ts";

type OnChange = (view: BackupsView) => void;

// The name of a place, and the line that says how it is.
export function usePlaceWords(): (place: BackupPlace) => { readonly name: string; readonly text: string } {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const ago = useAgo();
  return (place) => {
    const values = {
      when: ago(lastAt(place) ?? new Date().toISOString()),
      program: programName(place.online, t("otherProgram")),
    };
    const words = githubKey(place);
    return {
      name:
        place.kind === "github"
          ? tGitHub("name")
          : place.kind === "computer"
            ? t("thisComputer")
            : folderName(place.path),
      text: words === null ? t(placeKey(place), values) : tGitHub(words, values),
    };
  };
}

// True when only a new sign-in brings GitHub back.
export const needsSignIn = (place: BackupPlace): boolean =>
  place.kind === "github" && (place.problem === "signed-out" || place.problem === "changed");

// The one button that a place with a problem needs.
export function PlaceFix({
  place,
  onChange,
  onSignIn,
  label,
}: {
  readonly place: BackupPlace;
  readonly onChange: OnChange;
  // Starts the sign-in, whose code shows under the places.
  readonly onSignIn: () => void;
  // Other words for "Try again".
  readonly label?: string;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (place.problem === null) return null;
  if (needsSignIn(place))
    return (
      <Button size="sm" variant="primary" onClick={onSignIn}>
        {tGitHub("signIn")}
      </Button>
    );
  const startAgain = place.kind !== "github" && place.problem === "changed";
  const send = (): void => {
    setBusy(true);
    const path = startAgain ? `/api/backups/places/${place.id}/again` : "/api/backups/now";
    api
      .post(path, {}, BackupsView)
      .then(onChange, () => {
        toast.show("error", t("failed"));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Button size="sm" icon="refresh" busy={busy} onClick={send}>
      {startAgain ? t("startAgain") : (label ?? t("retry"))}
    </Button>
  );
}

export interface PlaceTasks {
  readonly adding: boolean;
  // Opens the folder picker for one more place.
  readonly pick: () => void;
  // Asks before it stops the copies to a place.
  readonly remove: (place: BackupPlace) => void;
  // What went wrong with the last folder, or null.
  readonly error: ReactNode;
  // Put them once on the page.
  readonly dialogs: ReactNode;
}

// Adds and removes places, with their dialogs, for every card that offers it.
export function usePlaceTasks(onChange: OnChange): PlaceTasks {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const toast = useToast();
  const words = usePlaceWords();
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<BackupPlace | null>(null);
  const add = async (path: string): Promise<void> => {
    setPicking(false);
    setAdding(true);
    setError(null);
    try {
      onChange(await api.post("/api/backups/places", { path }, BackupsView));
      toast.show("success", t("added", { name: folderName(path) }));
    } catch (failure) {
      setError(t(errorKey(failure)));
    }
    setAdding(false);
  };
  const remove = async (place: BackupPlace): Promise<void> => {
    setRemoving(null);
    try {
      onChange(await api.delete(`/api/backups/places/${place.id}`, BackupsView));
      toast.show("success", t("removed", { name: words(place).name }));
    } catch {
      toast.show("error", t("failed"));
    }
  };
  const cancel = (): void => {
    setRemoving(null);
  };
  return {
    adding,
    pick: () => {
      setPicking(true);
    },
    remove: setRemoving,
    error:
      error === null ? null : (
        <p className="backups-place__bad" role="alert">
          {error}
        </p>
      ),
    dialogs: (
      <>
        <FolderPickerDialog
          open={picking}
          start={null}
          title={t("pickTitle")}
          onClose={() => {
            setPicking(false);
          }}
          onPick={(path) => void add(path)}
        />
        <Dialog
          open={removing !== null}
          title={t("removeTitle")}
          onClose={cancel}
          actions={
            <>
              <Button onClick={cancel}>{t("cancel")}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (removing !== null) void remove(removing);
                }}
              >
                {t("removeYes")}
              </Button>
            </>
          }
        >
          {removing !== null && (
            <p>
              {removing.kind === "github"
                ? tGitHub("removeText")
                : t("removeText", { name: words(removing).name })}
            </p>
          )}
        </Dialog>
      </>
    ),
  };
}
