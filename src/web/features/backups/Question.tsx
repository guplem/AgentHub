import { useEffect, useRef, type ReactNode } from "react";
import { Button, Card } from "../../app/ui/index.ts";

export interface Choice {
  readonly primary?: boolean;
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
    <Card>
      <div className="stack backups-safe">
        <h2 ref={heading} tabIndex={-1} className="page__heading">
          {title}
        </h2>
        {children}
        {error !== null && (
          <p className="backups-place__bad" role="alert">
            {error}
          </p>
        )}
        <div className="backups-actions">
          {choices.map((choice, index) => (
            <Button
              key={choice.label}
              variant={choice.primary === true ? "primary" : "secondary"}
              busy={busy && index === 0}
              disabled={busy && index > 0}
              onClick={choice.run}
            >
              {choice.label}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  );
}
