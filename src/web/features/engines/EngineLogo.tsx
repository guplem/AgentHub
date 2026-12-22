import type { CSSProperties, ReactNode } from "react";
import type { EngineName } from "../../../shared/engine-port.ts";
import antigravity from "./logos/antigravity.svg";
import chatgpt from "./logos/chatgpt.svg";
import claude from "./logos/claude.svg";
import pi from "./logos/pi.svg";

// The vendors' own files, unchanged (`logos/README.md`). `fill` makes them look equally large, because
// each file has another margin around its mark.
const logos: Readonly<Record<EngineName, { readonly src: string; readonly fill: number }>> = {
  "claude-code": { src: claude, fill: 0.62 },
  codex: { src: chatgpt, fill: 1 },
  antigravity: { src: antigravity, fill: 0.92 },
  pi: { src: pi, fill: 1.08 },
};

// The logo of an AI, beside its name. The name says it to a screen reader.
export function EngineLogo({
  engine,
  size = 48,
}: {
  readonly engine: EngineName;
  readonly size?: number;
}): ReactNode {
  const { src, fill } = logos[engine];
  const inner = Math.round(size * fill);
  return (
    <span className="engine-logo" style={{ "--engine-logo-size": `${String(size)}px` } as CSSProperties}>
      <img src={src} alt="" width={inner} height={inner} />
    </span>
  );
}
