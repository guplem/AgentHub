import { useState, type ReactNode } from "react";
import { helpTitles } from "../../app/help-messages.ts";
import type { HelpTopic } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { Dialog, Icon } from "../../app/ui/index.ts";
import { HelpPage } from "./pages.tsx";

// A help page in a dialog, for a screen that the person must not lose, such as a step of the setup.
export function HelpInPlace({ topic }: { readonly topic: HelpTopic }): ReactNode {
  const title = useT(helpTitles);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="help-link"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon name="help" size={20} />
        <span>{title(topic)}</span>
      </button>
      <Dialog
        open={open}
        title={title(topic)}
        onClose={() => {
          setOpen(false);
        }}
      >
        {open && (
          <div className="stack help-in-place">
            <HelpPage topic={topic} inPlace />
          </div>
        )}
      </Dialog>
    </>
  );
}
