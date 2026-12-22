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
}: {
  readonly text: string;
  readonly size?: ButtonSize;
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
  return (
    <Button
      size={size}
      icon={copied ? "check" : "copy"}
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true);
          },
          () => undefined,
        );
      }}
    >
      {copied ? t("copied") : t("copy")}
    </Button>
  );
}
