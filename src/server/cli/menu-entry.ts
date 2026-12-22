import macIcon from "../../../assets/icon/agenthub.icns" with { type: "file" };
import { menuEntryControl, type MenuEntry } from "../platform/menu-entry.ts";
import type { CliContext } from "./command.ts";

export function menuEntry(context: CliContext): MenuEntry {
  return menuEntryControl({
    ...context,
    icon: context.webFiles?.["/assets/icons/icon-512.png"],
    macIcon,
  });
}
