import { useEffect, useRef, useState, type ReactNode } from "react";
import { BackupsView, type BackupPlace } from "../../../shared/backups.ts";
import { api } from "../../app/api.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Button, Dialog, useToast, type Press } from "../../app/ui/index.ts";
import { useAgo } from "./data.ts";
import { githubMessages } from "./github-messages.ts";
import { messages } from "./messages.ts";
import { errorKey, folderName, githubKey, lastAt, placeKey, programName } from "./words.ts";

// Long enough to see that something happens.
const lookMs = 900;

type OnChange = (view: BackupsView) => void;

// The name of a place, and the line that says how it is.
// `shown`: the time that the page says already.
export function usePlaceWords(
  shown: string | null = null,
): (place: BackupPlace) => { readonly name: string; readonly text: string } {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const ago = useAgo();
  return (place) => {
    const values = {
      when: ago(lastAt(place) ?? new Date().toISOString()),
      program: programName(place.online, t("otherProgram")),
    };
    const words = githubKey(place);
    const key = placeKey(place);
    const again = shown !== null && values.when === shown;
    return {
      name:
        place.kind === "github"
          ? tGitHub("name")
          : place.kind === "computer"
            ? t("thisComputer")
            : folderName(place.path),
      text:
        words === null
          ? again && key === "place-ok"
            ? t("place-fine")
            : again && key === "computer-ok"
              ? t("onlineDays")
              : t(again && key === "place-offline" ? "place-offline-never" : key, values)
          : tGitHub(again && words === "place-offline" ? "place-offline-never" : words, values),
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
  main = false,
}: {
  readonly place: BackupPlace;
  readonly onChange: OnChange;
  // Starts the sign-in, whose code shows under the places.
  readonly onSignIn: Press;
  // True where it is the first thing to do.
  readonly main?: boolean;
}): ReactNode {
  const t = useT(messages);
  const tGitHub = useT(githubMessages);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [still, setStill] = useState(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  if (place.problem === null) return null;
  if (needsSignIn(place))
    return (
      <Button size="sm" variant="primary" onClick={onSignIn}>
        {tGitHub("signIn")}
      </Button>
    );
  const startAgain = place.kind !== "github" && place.problem === "changed";
  const send = async (): Promise<void> => {
    setBusy(true);
    setStill(false);
    try {
      const path = startAgain ? `/api/backups/places/${place.id}/again` : "/api/backups/now";
      await api.post(path, {}, BackupsView);
      // The copies run after the answer. The place says whether they work.
      let view: BackupsView;
      let now: BackupPlace | undefined;
      do {
        await new Promise((done) => setTimeout(done, lookMs));
        view = await api.get("/api/backups", BackupsView);
        now = view.places.find((each) => each.id === place.id);
        // An unmounted button has nobody to tell.
      } while (here.current && now?.problem === place.problem && now.trying);
      onChange(view);
      setStill(now?.problem === place.problem);
    } catch {
      toast.show("error", t("failed"));
    }
    setBusy(false);
  };
  const full = place.problem === "full";
  const label = startAgain ? t("startAgain") : full ? t("freed") : t("retry");
  return (
    <>
      <Button
        size="sm"
        variant={main ? "primary" : "secondary"}
        icon="refresh"
        busy={busy}
        onClick={() => void send()}
      >
        {busy ? t("looking") : label}
      </Button>
      {still && (
        <p className="backups-still" role="status">
          {t(full ? "stillFull" : "stillSame")}
        </p>
      )}
    </>
  );
}

export interface PlaceTasks {
  readonly adding: boolean;
  // The places that go away now, by id.
  readonly leaving: readonly string[];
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
  const [leaving, setLeaving] = useState<readonly string[]>([]);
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
  // The dialog closes at once, because its Cancel could not take this back. The button of the place shows it.
  const remove = async (place: BackupPlace): Promise<void> => {
    setRemoving(null);
    setLeaving((now) => [...now, place.id]);
    try {
      onChange(await api.delete(`/api/backups/places/${place.id}`, BackupsView));
      toast.show("success", t("removed", { name: words(place).name }));
    } catch {
      toast.show("error", t("failed"));
    }
    setLeaving((now) => now.filter((id) => id !== place.id));
  };
  const cancel = (): void => {
    setRemoving(null);
  };
  return {
    adding,
    leaving,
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
