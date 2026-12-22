import type { ReactNode } from "react";
import type { SetupChange, SetupState } from "../../../shared/setup.ts";
import { Card, Icon } from "../../app/ui/index.ts";

export interface PartProps {
  readonly state: SetupState;
  // Saves a change of the progress, and says so when it fails.
  readonly act: (change: SetupChange) => void;
  // Ends the part and goes on with the next one.
  readonly settle: (as: "done" | "skipped") => void;
}

// A good end of a step: what works now, and the way on.
export function Good({
  title,
  text,
  children,
}: {
  readonly title: string;
  readonly text: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <Card>
      <div className="stack">
        <div className="setup-good" role="status">
          <span className="setup-good__mark">
            <Icon name="check" size={28} />
          </span>
          <div>
            <h2 className="page__heading">{title}</h2>
            <p>{text}</p>
          </div>
        </div>
        <div className="setup-actions">{children}</div>
      </div>
    </Card>
  );
}
