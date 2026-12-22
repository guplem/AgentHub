import { useEffect, useState, type ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { Button, type ButtonSize } from "./Button.tsx";
import { messages } from "./messages.ts";

const shownMs = 4_000;

// Copies a text, and says so. A phone that opens Agent Hub by a plain local address has no
// clipboard: then there is no button, and the text stays to read.
export function CopyButton({
  text,
  size = "md",
  quiet = false,
  label,
}: {
  readonly text: string;
  readonly size?: ButtonSize;
  // Only a small icon, for a place where something else matters more.
  readonly quiet?: boolean;
  // What the small icon copies, for a screen reader.
  readonly label?: string;
}): ReactNode {
  const t = useT(messages);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, shownMs);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);
  if (!("clipboard" in navigator) || !window.isSecureContext) return null;
  const copy = (): void => {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
      },
      () => undefined,
    );
  };
  const icon = copied ? "check" : "copy";
  if (quiet) {
    const words = copied ? t("copied") : (label ?? t("copy"));
    return (
      <Button iconOnly size="sm" variant="ghost" icon={icon} label={words} title={words} onClick={copy} />
    );
  }
  return (
    <Button size={size} icon={icon} onClick={copy}>
      {copied ? t("copied") : t("copy")}
    </Button>
  );
}
