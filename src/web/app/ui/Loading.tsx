import type { ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { loadingMessages } from "./loading-messages.ts";
import { Spinner } from "./Spinner.tsx";

export interface LoadingProps {
  readonly what: keyof (typeof loadingMessages)["en"];
}

// A part of a page that is not there yet, and what Agent Hub does meanwhile. It shows after a moment, so a
// quick answer flashes no words.
export function Loading({ what }: LoadingProps): ReactNode {
  const t = useT(loadingMessages);
  return (
    <p className="ui-loading" role="status">
      <Spinner />
      <span>{t(what)}</span>
    </p>
  );
}
