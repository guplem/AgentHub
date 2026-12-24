import type { ReactNode } from "react";
import { levels, type Level } from "../../../shared/levels.ts";
import { useT } from "../../app/i18n/index.ts";
import { Select } from "../../app/ui/index.ts";
import { levelMessages } from "./level-messages.ts";

// How much intelligence the next message uses.
export function LevelPicker({
  value,
  onChange,
}: {
  readonly value: Level;
  readonly onChange: (level: Level) => void;
}): ReactNode {
  const t = useT(levelMessages);
  return (
    <Select
      className="chats-level"
      icon="brain"
      up
      quiet
      showLabel
      align="end"
      label={t("level")}
      items={levels.map((id) => ({ id, label: t(id), text: t(`${id}Text`) }))}
      value={value}
      onChange={(id) => {
        const level = levels.find((each) => each === id);
        if (level !== undefined) onChange(level);
      }}
    />
  );
}
