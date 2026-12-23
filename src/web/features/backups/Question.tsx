import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, StepCard, StepTitle, type Press } from "../../app/ui/index.ts";

export interface Choice {
  readonly primary?: boolean;
  // The way back, quieter than an answer.
  readonly back?: boolean;
  readonly label: string;
  readonly run: Press;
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
  const [pressed, setPressed] = useState<string | null>(null);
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
          {choices.map((choice) => (
            <Button
              key={choice.label}
              variant={choice.primary === true ? "primary" : choice.back === true ? "ghost" : "secondary"}
              disabled={busy && pressed !== choice.label}
              onClick={() => {
                setPressed(choice.label);
                return choice.run();
              }}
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
