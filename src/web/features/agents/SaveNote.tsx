import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Icon } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import type { SaveState } from "./saving.ts";

// Says beside a part of the settings that its change is kept, or that it is not.
export function SaveNote({ state }: { readonly state: SaveState | undefined }): ReactNode {
  const t = useT(messages);
  return (
    <span className="agents-saved" data-state={state} role="status">
      {state === "saved" && (
        <>
          <Icon name="check" size={16} />
          {t("saved")}
        </>
      )}
      {state === "error" && t("saveError")}
    </span>
  );
}
