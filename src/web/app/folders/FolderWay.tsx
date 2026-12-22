import { Fragment, useEffect, useState, type ReactNode } from "react";
import { FolderListing, type FolderPlace } from "../../../shared/folders.ts";
import { api } from "../api.ts";
import { useT } from "../i18n/index.ts";
import { Icon } from "../ui/index.ts";
import "./folder-way.css";
import { friendlyPath, wayText } from "./friendly-path.ts";
import { messages } from "./messages.ts";
import { listingPath } from "./picker-logic.ts";

// The folders that a person knows by name. They stay the same while the page is open, so every path
// on a page shares one question to the computer.
let known: Promise<readonly FolderPlace[]> | null = null;
function knownPlaces(): Promise<readonly FolderPlace[]> {
  known ??= api.get(listingPath(null), FolderListing).then(
    (listing) => listing.places,
    () => {
      known = null;
      return [];
    },
  );
  return known;
}

// Gives the words for a path, such as "Documents › Agents". While the known folders load, it gives
// only the name of the folder.
export function useFolderWay(): (path: string) => string {
  const t = useT(messages);
  const [places, setPlaces] = useState<readonly FolderPlace[] | null>(null);
  useEffect(() => {
    let current = true;
    void knownPlaces().then((found) => {
      if (current) setPlaces(found);
    });
    return () => {
      current = false;
    };
  }, []);
  return (path) => {
    const names = {
      home: t("home"),
      documents: t("documents"),
      desktop: t("desktop"),
      downloads: t("downloads"),
    };
    const parts = friendlyPath(path, places ?? [], names);
    return places === null ? (parts.at(-1) ?? path) : wayText(parts);
  };
}

// Where a folder is, in friendly words. A tap shows the whole path, which wraps only between names.
export function FolderWay({ path }: { readonly path: string }): ReactNode {
  const t = useT(messages);
  const way = useFolderWay();
  return (
    <details className="folder-way">
      <summary title={t("fullPath")}>
        <span>{way(path)}</span>
        <Icon name="chevron-right" size={16} />
      </summary>
      <p className="folder-way__full" translate="no">
        {path.split(/(?<=[\\/])/).map((part, index) => (
          <Fragment key={index}>
            {part}
            <wbr />
          </Fragment>
        ))}
      </p>
    </details>
  );
}
