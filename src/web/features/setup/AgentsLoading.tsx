import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Button, Spinner } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// While the agents load, or when they do not.
export function AgentsLoading({
  error,
  reload,
}: {
  readonly error: string | null;
  readonly reload: () => void;
}): ReactNode {
  const t = useT(messages);
  if (error === null) return <Spinner />;
  return (
    <div className="stack" role="alert">
      <p>{t("loadFailed")}</p>
      <Button icon="refresh" className="setup-start" onClick={reload}>
        {t("retry")}
      </Button>
    </div>
  );
}
