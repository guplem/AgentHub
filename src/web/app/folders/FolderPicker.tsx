import { useEffect, useRef, useState, type SyntheticEvent, type ReactNode } from "react";
import { FolderListing, type FolderPlace } from "../../../shared/folders.ts";
import { api } from "../api.ts";
import { useT } from "../i18n/index.ts";
import { Button, Icon, Spinner, TextField, type IconName } from "../ui/index.ts";
import { waySteps } from "./friendly-path.ts";
import { messages } from "./messages.ts";
import {
  errorKey,
  folderAbove,
  isFolderMissing,
  listingPath,
  selectedPlace,
  type PickerErrorKey,
} from "./picker-logic.ts";

export interface FolderPickerProps {
  // The folder to show. Null shows the home folder.
  readonly value: string | null;
  // Called each time another folder is open, with its full path.
  readonly onChange: (path: string) => void;
  // The person looks for a folder that is there already, so nothing offers to make one.
  readonly existing?: boolean;
  // True while the person gives a name to a new folder that is not there yet.
  readonly onNaming?: (naming: boolean) => void;
}

const placeIcons: Readonly<Record<FolderPlace["kind"], IconName>> = {
  home: "home",
  documents: "file",
  desktop: "monitor",
  downloads: "download",
  drive: "drive",
};

export function FolderPicker({ value, onChange, existing = false, onNaming }: FolderPickerProps): ReactNode {
  const t = useT(messages);
  const [target, setTarget] = useState<string | null>(value);
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [failure, setFailure] = useState<PickerErrorKey | null>(null);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState<PickerErrorKey | null>(null);
  const [saving, setSaving] = useState(false);
  const fellBack = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const shown = useRef<string | null>(null);
  shown.current = listing?.path ?? null;

  // A new value from the parent that is not the folder on screen opens that folder.
  useEffect(() => {
    if (value !== null && value !== shown.current) setTarget(value);
  }, [value]);

  useEffect(() => {
    let current = true;
    setFailure(null);
    api.get(listingPath(target), FolderListing).then(
      (next) => {
        if (!current) return;
        setListing(next);
        onChangeRef.current(next.path);
      },
      (error: unknown) => {
        if (!current) return;
        if (target !== null && !fellBack.current && isFolderMissing(error)) {
          fellBack.current = true;
          setTarget(null);
          return;
        }
        setFailure(errorKey(error));
      },
    );
    return () => {
      current = false;
    };
  }, [target, version]);

  // The button that the person pressed goes away with the folder that it opened, so the focus goes on
  // from where they are now.
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    root.current?.querySelector<HTMLElement>('[aria-current], [aria-pressed="true"]')?.focus();
  }, [listing]);

  useEffect(() => {
    onNaming?.(creating);
  }, [creating, onNaming]);

  const open = (path: string): void => {
    moved.current = true;
    setCreating(false);
    setCreateError(null);
    setTarget(path);
  };

  const create = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (listing === null || saving) return;
    setSaving(true);
    setCreateError(null);
    api.post("/api/folders", { parent: listing.path, name }, FolderListing).then(
      (next) => {
        setSaving(false);
        setCreating(false);
        setName("");
        setListing(next);
        setTarget(next.path);
        onChangeRef.current(next.path);
      },
      (error: unknown) => {
        setSaving(false);
        setCreateError(errorKey(error));
      },
    );
  };

  if (listing === null) {
    return (
      <div className="folder-picker">
        {failure === null ? (
          <Spinner />
        ) : (
          <div className="folder-picker__problem">
            <p role="alert" className="folder-picker__error">
              {t(failure)}
            </p>
            <Button
              icon="refresh"
              onClick={() => {
                setVersion((n) => n + 1);
              }}
            >
              {t("tryAgain")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const place = selectedPlace(listing.places, listing.path);
  const placeLabel = (item: FolderPlace): string => (item.kind === "drive" ? item.name : t(item.kind));
  // A known folder has the name of its place, in the person's language, as Windows shows it.
  const nameOf = (folder: { readonly name: string; readonly path: string }): string => {
    const known = selectedPlace(listing.places, folder.path);
    return known === null ? folder.name : placeLabel(known);
  };
  const way = waySteps(listing.path, listing.places, {
    home: t("home"),
    documents: t("documents"),
    desktop: t("desktop"),
    downloads: t("downloads"),
  });
  const above = folderAbove(listing, way.length);
  return (
    <div ref={root} className="folder-picker">
      <ul className="folder-picker__places" aria-label={t("places")}>
        {listing.places.map((item) => (
          <li key={item.path}>
            <button
              type="button"
              className="folder-picker__place"
              aria-pressed={place === item}
              onClick={() => {
                open(item.path);
              }}
            >
              <Icon name={placeIcons[item.kind]} size={18} />
              {placeLabel(item)}
            </button>
          </li>
        ))}
      </ul>
      {/* At one of the places above, its button says it already. */}
      {place === null && (
        <nav aria-label={t("current")}>
          <ol className="folder-picker__way">
            {way.map((step, index) => (
              <li key={index}>
                {index > 0 && <Icon name="chevron-right" size={16} />}
                {index === way.length - 1 ? (
                  <span aria-current="location" tabIndex={-1}>
                    {step.name}
                  </span>
                ) : step.path === null ? (
                  <span>{step.name}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (step.path !== null) open(step.path);
                    }}
                  >
                    {step.name}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      {above !== null && (
        <Button
          variant="ghost"
          size="sm"
          icon="arrow-up"
          className="folder-picker__quiet"
          onClick={() => {
            open(above);
          }}
        >
          {t("above")}
        </Button>
      )}
      {/* Above the list, so a long one does not push it out of reach. */}
      {existing ? null : creating ? (
        <form className="folder-picker__form" onSubmit={create}>
          <TextField
            label={t("newFolderName")}
            value={name}
            autoFocus
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value);
            }}
            {...(createError === null ? {} : { error: t(createError) })}
          />
          <div className="folder-picker__form-actions">
            <Button
              variant="ghost"
              onClick={() => {
                setCreating(false);
                setCreateError(null);
              }}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" busy={saving} disabled={name.trim() === ""}>
              {t("create")}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          icon="folder-plus"
          className="folder-picker__quiet"
          onClick={() => {
            setCreating(true);
          }}
        >
          {t("newFolder")}
        </Button>
      )}
      {failure !== null && (
        <p role="alert" className="folder-picker__error">
          {t(failure)}
        </p>
      )}
      {listing.folders.length === 0 ? (
        <p className="folder-picker__empty">{t("noFolders")}</p>
      ) : (
        <ul className="folder-picker__list" aria-label={t("folders", { name: nameOf(listing) })}>
          {listing.folders.map((folder) => (
            <li key={folder.path}>
              <button
                type="button"
                className="folder-picker__row"
                aria-label={t("open", { name: nameOf(folder) })}
                onClick={() => {
                  open(folder.path);
                }}
              >
                <Icon name="folder" />
                <span className="folder-picker__row-name">{nameOf(folder)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
