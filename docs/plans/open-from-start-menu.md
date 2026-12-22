# Plan: open Agent Hub from the Start menu (#147)

1. `agenthub launch` (`src/server/cli/commands/launch.ts`): what the entry runs. It starts Agent Hub when it is stopped and opens the page. Two clicks at once open one page. After 6 seconds with no answer, or on a problem, it opens a small page of its own instead, which goes on to Agent Hub by itself.
2. That page (`src/server/cli/launch-page.ts`): one address with a random part, on `127.0.0.1`, no script. States: starting, port taken (button "Use another address"), not started (button "Try again").
3. The entry (`src/server/platform/menu-entry.ts`): `ensure` and `remove`. Windows: `Agent Hub.lnk` that runs `conhost --headless "<agenthub.exe>" launch`, as the start at sign-in does. Linux: `agenthub.desktop` and the icon.
4. A mark in the data home, `state/menu-entry.json`, remembers where the entry went. Mark and no entry: the person deleted it, so nothing happens. Entry with other content: it is made again.
5. `run` calls `ensure` after a good start, so an updated copy gets the entry. `service install` calls it too. `service remove` calls `remove`.
6. `scripts/smoke-install.ts` proves it on Windows and Linux.
7. The words on the page, after #145 merges.

## Decisions

- **A page, not a dialog.** Linux has no dialog that every desktop has, and a page can hold the button that fixes the problem. The tray stays as it is.
- **Only an installed program makes an entry:** a release version, one program file, the usual data home and a real engine.
- **PowerShell writes the `.lnk`** through `Shell.Application`: `WScript.Shell` loses letters outside the code page of Windows, such as in a user name.
