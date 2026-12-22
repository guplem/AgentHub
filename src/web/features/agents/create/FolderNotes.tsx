import type { ReactNode } from "react";
import { useFeatures } from "../../../app/agents-context.tsx";

// What the other features say about a folder that an agent may live in, such as its backup.
export function FolderNotes({ folder }: { readonly folder: string }): ReactNode {
  return useFeatures().map(({ id, agent }) =>
    agent?.FolderNote === undefined ? null : <agent.FolderNote key={`${id} ${folder}`} folder={folder} />,
  );
}
