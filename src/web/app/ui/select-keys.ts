// What a key does in a `Select`. `active` is the marked option, which on a closed list is the chosen one.
export interface SelectState {
  readonly open: boolean;
  readonly active: number;
  readonly labels: readonly string[];
}

export type SelectStep =
  { readonly do: "open" | "move" | "pick"; readonly active: number } | { readonly do: "close" };

const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

// Null leaves the key to the page.
export function selectKey(key: string, { open, active, labels }: SelectState): SelectStep | null {
  const last = labels.length - 1;
  const choose = key === "Enter" || key === " ";
  if (!open && (choose || key === "ArrowDown" || key === "ArrowUp")) return { do: "open", active };
  if (choose) return { do: "pick", active };
  if (open) {
    if (key === "ArrowDown") return { do: "move", active: Math.min(active + 1, last) };
    if (key === "ArrowUp") return { do: "move", active: Math.max(active - 1, 0) };
    if (key === "Home") return { do: "move", active: 0 };
    if (key === "End") return { do: "move", active: last };
    if (key === "Escape") return { do: "close" };
  }
  if (key.length !== 1) return null;
  // The options after the marked one first, then around.
  const next = labels
    .map((_, step) => (active + 1 + step) % labels.length)
    .find((index) => plain(labels[index] ?? "").startsWith(plain(key)));
  return next === undefined ? null : { do: open ? "move" : "open", active: next };
}
