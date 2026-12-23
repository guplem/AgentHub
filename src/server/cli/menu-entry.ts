import macIcon from "../../../assets/icon/agenthub.icns" with { type: "file" };
import { menuEntryControl, type MenuEntry } from "../platform/menu-entry.ts";
import { showInAppList } from "../platform/windows-app-list.ts";
import type { CliContext } from "./command.ts";

export function menuEntry(context: CliContext): MenuEntry {
  return menuEntryControl({
    ...context,
    icon: context.webFiles?.["/assets/icons/icon-512.png"],
    macIcon,
  });
}

// Among the installed apps of Windows, with the button that uninstalls it. Nothing elsewhere.
export const joinAppList = (context: CliContext): Promise<void> => showInAppList(context);
