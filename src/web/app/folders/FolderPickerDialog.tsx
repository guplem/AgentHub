import { useState, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { Button, Dialog } from "../ui/index.ts";
import { FolderPicker } from "./FolderPicker.tsx";
import { messages } from "./messages.ts";

export interface FolderPickerDialogProps {
  readonly open: boolean;
  // The folder to show first. Null shows the home folder.
  readonly start: string | null;
  readonly title?: string;
  // The person looks for a folder that is there already.
  readonly existing?: boolean;
  readonly onClose: () => void;
  readonly onPick: (path: string) => void;
}

export function FolderPickerDialog({
  open,
  start,
  title,
  existing = false,
  onClose,
  onPick,
}: FolderPickerDialogProps): ReactNode {
  const t = useT(messages);
  // The folder the picker has reported. Null until it shows one, and again at each opening,
  // so a folder from an earlier opening can never be chosen.
  const [current, setCurrent] = useState<string | null>(null);
  // A name that is not a folder yet: choosing now would take the folder around it.
  const [naming, setNaming] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCurrent(null);
      setNaming(false);
    }
  }
  return (
    <Dialog
      open={open}
      title={title ?? t("title")}
      onClose={onClose}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            icon="check"
            disabled={current === null || naming}
            onClick={() => {
              if (current !== null) onPick(current);
            }}
          >
            {t("choose")}
          </Button>
        </>
      }
    >
      {open && <FolderPicker existing={existing} value={start} onChange={setCurrent} onNaming={setNaming} />}
    </Dialog>
  );
}
