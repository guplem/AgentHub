import type { CSSProperties, ReactNode } from "react";

// The kit page is for screenshots only, so its layout lives here as plain style objects.
export const rowStyle: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 };
export const gridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
  gap: 12,
};
export const columnStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 16,
  maxWidth: 440,
};

export function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0, fontSize: "var(--text-xl)", fontWeight: 800 }}>{title}</h2>
      {children}
    </section>
  );
}
