import { useEffect, useRef, type ReactNode } from "react";
import { Button, StepCard, StepTitle } from "../../app/ui/index.ts";

export interface Choice {
  readonly primary?: boolean;
  // The way back, quieter than an answer.
  readonly back?: boolean;
  readonly label: string;
  readonly run: () => void;
}

// One question: a title, a few words, and the answers as buttons.
export function Question({
  title,
  busy,
  error,
  choices,
  children,
}: {
  readonly title: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly choices: readonly Choice[];
  readonly children: ReactNode;
}): ReactNode {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that was pressed is gone, so the keyboard goes to the new question.
  useEffect(() => {
    heading.current?.focus();
  }, [title]);
  return (
    <StepCard>
      <div className="stack backups-safe">
        <StepTitle ref={heading} tabIndex={-1}>
          {title}
        </StepTitle>
        {children}
        {error !== null && (
          <p className="backups-place__bad" role="alert">
            {error}
          </p>
        )}
        <div className="actions backups-actions">
          {choices.map((choice, index) => (
            <Button
              key={choice.label}
              variant={choice.primary === true ? "primary" : choice.back === true ? "ghost" : "secondary"}
              busy={busy && index === 0}
              disabled={busy && index > 0}
              onClick={choice.run}
              {...(choice.back === true ? { icon: "chevron-left" as const } : {})}
            >
              {choice.label}
            </Button>
          ))}
        </div>
      </div>
    </StepCard>
  );
}
