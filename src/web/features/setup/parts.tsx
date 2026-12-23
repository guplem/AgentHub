import type { ReactNode } from "react";
import type { SetupChange, SetupState } from "../../../shared/setup.ts";
import { useT } from "../../app/i18n/index.ts";
import { useNoAnswer } from "../../app/no-answer.ts";
import { Button, Icon, StepTitle, type Press } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

export interface PartProps {
  readonly state: SetupState;
  // Saves a change of the progress, and says so when it fails. Return it from a press, so its button shows that.
  readonly act: (change: SetupChange) => unknown;
  // Ends the part and goes on with the next one.
  readonly settle: (as: "done" | "skipped") => unknown;
}

// One question or one piece of news: its title, a few words, and the ways on.
export function Ask({
  title,
  good = false,
  children,
}: {
  readonly title: string;
  // Something works now.
  readonly good?: boolean;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <div className="stack">
      {good && (
        <span className="setup-mark">
          <Icon name="check" size={30} />
        </span>
      )}
      <StepTitle>{title}</StepTitle>
      {children}
    </div>
  );
}

// The main way on.
export function GoOn({ onPress, label }: { readonly onPress: Press; readonly label?: string }): ReactNode {
  const t = useT(messages);
  return (
    <Button variant="primary" onClick={onPress}>
      {label ?? t("goOn")}
    </Button>
  );
}

// The same way on, where the step has a more important button.
export function GoOnAnyway({ onPress }: { readonly onPress: Press }): ReactNode {
  const t = useT(messages);
  return <Button onClick={onPress}>{t("goOn")}</Button>;
}

// A quiet other way.
export function Quiet({
  onPress,
  back = false,
  children,
}: {
  readonly onPress: Press;
  readonly back?: boolean;
  readonly children: string;
}): ReactNode {
  return (
    <Button
      variant="ghost"
      className="setup-quiet"
      onClick={onPress}
      {...(back ? { icon: "chevron-left" as const } : {})}
    >
      {children}
    </Button>
  );
}

// Leaves the part for later.
export function NotNow({ onPress }: { readonly onPress: Press }): ReactNode {
  const t = useT(messages);
  return <Quiet onPress={onPress}>{t("later")}</Quiet>;
}

// What the part needs did not load.
export function LoadFailed({ onRetry }: { readonly onRetry: Press }): ReactNode {
  const t = useT(messages);
  const noAnswer = useNoAnswer();
  return (
    <div className="stack" role="alert">
      <StepTitle>{t("loadFailedTitle")}</StepTitle>
      <p>{noAnswer}</p>
      <GoOn onPress={onRetry} label={t("retry")} />
    </div>
  );
}
