import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { ComputerSettings } from "../desktop/index.tsx";
import { messages } from "./messages.ts";
import { Ask, GoOn, type PartProps } from "./parts.tsx";

// Part 5: start with the computer, and keep it awake. Both work as they come. The updates stay in
// settings, because they need no answer.
export function ComputerPart({ settle }: PartProps): ReactNode {
  const t = useT(messages);
  return (
    <Ask title={t("computerTitle")}>
      <p>{t("computerText")}</p>
      <div className="setup-box">
        <ComputerSettings heading={false} updates={false} />
      </div>
      <GoOn
        onPress={() => {
          settle("done");
        }}
      />
    </Ask>
  );
}
