import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n/index.ts";
import { Button } from "./Button.tsx";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { messages } from "./messages.ts";

export type ToastKind = "info" | "success" | "error";

interface ToastItem {
  readonly id: number;
  readonly kind: ToastKind;
  readonly text: string;
}

export interface ToastApi {
  readonly show: (kind: ToastKind, text: string) => void;
}

const hideAfterMs = 5000;
const kindIcon: Record<ToastKind, IconName> = { info: "info", success: "check-circle", error: "warning" };

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (api === null) throw new Error("useToast needs a ToastProvider above it.");
  return api;
}

function ToastView({
  item,
  onDismiss,
}: {
  readonly item: ToastItem;
  readonly onDismiss: (id: number) => void;
}): ReactNode {
  const t = useT(messages);
  useEffect(() => {
    // An error stays until the person closes it, so a slow reader never loses it.
    if (item.kind === "error") return;
    const timer = setTimeout(() => {
      onDismiss(item.id);
    }, hideAfterMs);
    return () => {
      clearTimeout(timer);
    };
  }, [item.id, item.kind, onDismiss]);
  return (
    <div
      className={cx("ui-toast", `ui-toast--${item.kind}`)}
      {...(item.kind === "error" ? { role: "alert" } : {})}
    >
      <Icon name={kindIcon[item.kind]} size={22} className="ui-toast__icon" />
      <p className="ui-toast__text">{item.text}</p>
      <Button
        iconOnly
        variant="ghost"
        size="sm"
        icon="close"
        label={t("dismiss")}
        onClick={() => {
          onDismiss(item.id);
        }}
      />
    </div>
  );
}

export function ToastProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [items, setItems] = useState<readonly ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number): void => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);
  const show = useCallback((kind: ToastKind, text: string): void => {
    const id = nextId.current++;
    setItems((current) => [...current.slice(-3), { id, kind, text }]);
  }, []);
  const api = useMemo<ToastApi>(() => ({ show }), [show]);
  const region = useRef<HTMLDivElement>(null);
  // A modal dialog makes the rest of the page inert, so while one is open the list lives inside it.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const findHost = (): void => {
      const modals = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].filter((dialog) =>
        dialog.matches(":modal"),
      );
      setHost(modals.at(-1) ?? null);
    };
    findHost();
    // A dialog that closes takes the list back to the page.
    document.addEventListener("close", findHost, true);
    return () => {
      document.removeEventListener("close", findHost, true);
    };
  }, [items]);
  // The list is a popover, so it sits in the top layer, above the dialog's backdrop too. Showing it
  // again after each new toast moves it above a dialog that opened later.
  useEffect(() => {
    const element = region.current;
    if (element === null || typeof element.showPopover !== "function") return;
    if (element.matches(":popover-open")) element.hidePopover();
    if (items.length > 0) element.showPopover();
  }, [items, host]);
  const list = (
    <div ref={region} className="ui-toasts" popover="manual" aria-live="polite" role="status">
      {items.map((item) => (
        <ToastView key={item.id} item={item} onDismiss={dismiss} />
      ))}
    </div>
  );
  return (
    <ToastContext value={api}>
      {children}
      {host === null ? list : createPortal(list, host)}
    </ToastContext>
  );
}
