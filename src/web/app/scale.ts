import { useSyncExternalStore } from "react";

export type Scale = "large" | "compact";

// When the page uses the compact sizes of `styles/tokens.css`: a wide window on a computer with a
// mouse. The question is the same there, and a test compares the two.
export const compactQuery = "(min-width: 900px) and (hover: hover) and (pointer: fine)";

const compact = (): boolean => typeof matchMedia === "function" && matchMedia(compactQuery).matches;

function listen(changed: () => void): () => void {
  if (typeof matchMedia !== "function") return () => undefined;
  const query = matchMedia(compactQuery);
  query.addEventListener("change", changed);
  return () => {
    query.removeEventListener("change", changed);
  };
}

export function useScale(): Scale {
  return useSyncExternalStore(listen, compact) ? "compact" : "large";
}
