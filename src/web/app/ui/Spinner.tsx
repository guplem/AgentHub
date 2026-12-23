import type { ReactNode } from "react";

export interface SpinnerProps {
  readonly size?: number;
}

// Only the wheel. Words beside it must say what goes on: `Loading` has them for a part of a page.
export function Spinner({ size = 20 }: SpinnerProps): ReactNode {
  return <span className="ui-spinner" style={{ width: size, height: size }} aria-hidden />;
}
