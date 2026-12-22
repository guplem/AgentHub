import type { ReactNode } from "react";
import type { HealthProblem } from "../../app/feature.ts";
import { translate } from "../../app/i18n/define.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Icon } from "../../app/ui/index.ts";
import { EngineLogo } from "../engines/index.tsx";

// Each thing that is broken: what happened, and one button to the page that guides the fix.
export function Problems({ problems }: { readonly problems: readonly HealthProblem[] }): ReactNode {
  const { language } = usePreferences();
  if (problems.length === 0) return null;
  return (
    <ul className="settings-problems">
      {problems.map((problem) => {
        const say = (ref: HealthProblem["title"]): string =>
          translate(ref.catalogue, language, ref.key, problem.values);
        return (
          <li key={problem.id} className="settings-problem">
            <Icon name="warning" size={26} className="settings-problem__icon" />
            {problem.engine !== undefined && <EngineLogo engine={problem.engine} size={40} />}
            <div className="settings-problem__text">
              <p className="settings-problem__title">{say(problem.title)}</p>
              <p>{say(problem.text)}</p>
            </div>
            <Link to={problem.to} className="ui-button ui-button--primary ui-button--md">
              <span className="ui-button__text">{say(problem.action)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
