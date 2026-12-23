import type { ReactNode } from "react";
import type { SetupProblem } from "../../../shared/engine-setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Disclosure, Icon, type Press } from "../../app/ui/index.ts";
import { extraDetail, problemKeys } from "./flow.ts";
import { messages } from "./messages.ts";

export interface ProblemProps {
  readonly problem: SetupProblem;
  // The program's own words, for a person who helps.
  readonly detail?: string;
  readonly onRetry?: Press;
}

// What went wrong, in plain words, and what to do next.
export function Problem({ problem, detail, onRetry }: ProblemProps): ReactNode {
  const t = useT(messages);
  const said = t(problemKeys[problem]);
  const more = extraDetail(said, detail);
  return (
    <div className="engine-problem" role="alert">
      <p className="engine-problem__text">
        <Icon name="warning" size={20} />
        <span>{said}</span>
      </p>
      {onRetry !== undefined && (
        <Button variant="primary" icon="refresh" onClick={onRetry}>
          {t("tryAgain")}
        </Button>
      )}
      {more !== null && (
        <Disclosure label={t("details")}>
          <p className="engine-problem__detail">{more}</p>
        </Disclosure>
      )}
    </div>
  );
}
