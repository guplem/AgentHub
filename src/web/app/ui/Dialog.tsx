import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { Button } from "./Button.tsx";
import { messages } from "./messages.ts";

export interface DialogProps {
  readonly open: boolean;
  // Called once when the person closes the dialog: the close button, Escape or the backdrop.
  // Not called when the parent closes it by setting `open` to false.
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
  const wanted = useRef(open);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    wanted.current = open;
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // The native close event is the one way out, so onClose runs once, and only when the person
  // closed the dialog while the parent still wanted it open.
  const onNativeClose = (): void => {
    if (wanted.current) onClose();
  };
  const close = (): void => {
    ref.current?.close();
  };
  // A press that starts and ends on the dialog element itself, not on its panel, is on the backdrop.
  const onPointerDown = (event: MouseEvent<HTMLDialogElement>): void => {
    pressedBackdrop.current = event.target === event.currentTarget;
  };
  const onClick = (event: MouseEvent<HTMLDialogElement>): void => {
    if (pressedBackdrop.current && event.target === event.currentTarget) close();
    pressedBackdrop.current = false;
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-labelledby={titleId}
      onClose={onNativeClose}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <div className="ui-dialog__panel">
        <header className="ui-dialog__header">
          <h2 id={titleId} className="ui-dialog__title">
            {title}
          </h2>
          <Button iconOnly variant="ghost" icon="close" label={t("close")} onClick={close} />
        </header>
        <div className="ui-dialog__body">{children}</div>
        {actions !== undefined && <footer className="ui-dialog__actions">{actions}</footer>}
      </div>
    </dialog>
  );
}
