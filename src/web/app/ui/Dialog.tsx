import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { Button } from "./Button.tsx";
import { messages } from "./messages.ts";

export interface DialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly children?: ReactNode;
  // Buttons at the foot of the dialog.
  readonly actions?: ReactNode;
}

export function Dialog({ open, onClose, title, children, actions }: DialogProps): ReactNode {
  const t = useT(messages);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function onBackdrop(event: MouseEvent<HTMLDialogElement>): void {
    // A click on the dialog element itself, not on its content, is a click on the backdrop.
    if (event.target === event.currentTarget) onClose();
  }

  return (
    <dialog ref={ref} className="ui-dialog" aria-labelledby={titleId} onClose={onClose} onClick={onBackdrop}>
      <div className="ui-dialog__panel">
        <header className="ui-dialog__header">
          <h2 id={titleId} className="ui-dialog__title">
            {title}
          </h2>
          <Button iconOnly variant="ghost" icon="close" label={t("close")} onClick={onClose} />
        </header>
        <div className="ui-dialog__body">{children}</div>
        {actions !== undefined && <footer className="ui-dialog__actions">{actions}</footer>}
      </div>
    </dialog>
  );
}
