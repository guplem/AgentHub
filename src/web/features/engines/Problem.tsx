import type { ReactNode } from "react";
import type { SetupProblem } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Icon } from "../../app/ui/index.ts";
import { problemKeys } from "./flow.ts";
import { messages } from "./messages.ts";

export interface ProblemProps {
  readonly problem: SetupProblem;
  // The program's own words, shown small, for help.
  readonly detail?: string;
  readonly onRetry?: () => void;
}

// What went wrong, in plain words, and what to do next.
export function Problem({ problem, detail, onRetry }: ProblemProps): ReactNode {
  const t = useT(messages);
  return (
    <div className="engine-problem" role="alert">
      <p className="engine-problem__text">
        <Icon name="warning" size={20} />
        <span>{t(problemKeys[problem])}</span>
      </p>
      {detail !== undefined && detail !== "" && <p className="page__note">{t("details", { detail })}</p>}
      {onRetry !== undefined && (
        <Button variant="secondary" icon="refresh" onClick={onRetry}>
          {t("tryAgain")}
        </Button>
      )}
    </div>
  );
}
