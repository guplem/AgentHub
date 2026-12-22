// The files that one open panel read, and whether one of them is different now. It looks at a few
// files again and again, which works the same on every system and in a network folder.
import { stat } from "node:fs/promises";

// A mark that changes when the file does. A file that is not there, or a folder, has one too, so a panel that
// looked for it shows it once it comes.
export async function markOf(path: string | null): Promise<string> {
  const info = path === null ? null : await stat(path).catch(() => null);
  return info?.isFile() !== true ? "none" : `${String(info.mtimeMs)}:${String(info.size)}`;
}

export interface PanelReads {
  // The panel got `name` as it was with this mark.
  readonly add: (name: string, mark: string) => void;
  // True once when a file changed and then stayed the same between two looks, so a file that the
  // agent still writes does not show half done.
  readonly changed: (markNow: (name: string) => Promise<string>) => Promise<boolean>;
}

const most = 200;

export function panelReads(): PanelReads {
  const files = new Map<string, { mark: string; next: string | null }>();
  return {
    add: (name, mark) => {
      if (files.has(name) || files.size < most) files.set(name, { mark, next: null });
    },
    changed: async (markNow) => {
      let changed = false;
      for (const [name, before] of [...files]) {
        const mark = await markNow(name);
        const file = files.get(name);
        // The panel read it again while this looked.
        if (file !== before) continue;
        if (mark === file.mark) file.next = null;
        else if (mark !== file.next) file.next = mark;
        else {
          file.mark = mark;
          file.next = null;
          changed = true;
        }
      }
      return changed;
    },
  };
}
