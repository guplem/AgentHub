# Install Agent Hub

Agent Hub lets you manage your own AI agents and chat with them from any device. This guide installs it on Windows. A short Linux part is at the end.

You need:

- A Windows 10 or 11 computer.
- An internet connection.
- About 5 minutes.
- No administrator rights.

## 1. Open PowerShell

PowerShell is a window where you paste one line. Press the Windows key, type `PowerShell`, and press Enter. Do not choose "Run as administrator".

![The Start menu with PowerShell typed in the search box](pictures/start-menu.svg)

## 2. Paste the line

Copy this line. Select the line below, then press Ctrl and C.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
```

Click inside the PowerShell window. Press Ctrl and V. If nothing appears, right-click once. The line appears. Press Enter.

![PowerShell with the install line pasted](pictures/powershell-paste.svg)

## 3. What you will see

PowerShell prints a few lines. They look like this:

![PowerShell showing the install lines and the ready message](pictures/powershell-done.svg)

The window shows these lines in the language of Windows.

When you read "Agent Hub is ready", your browser opens Agent Hub. The setup continues there, one step at a time. You can close the PowerShell window.

![The browser showing Agent Hub](pictures/browser.svg)

## Security notes

- Windows normally shows no warning for this install. If Windows asks anyway, click More info, then Run anyway.
- Your antivirus may check the new program for a while the first time. The start can then take a minute. Wait.
- If your antivirus blocks it, allow `agenthub.exe` in the antivirus, then run the line again.

## When something fails

Each message below ends the install. Nothing half-installed is left to clean up.

| Message | What to do |
| --- | --- |
| The download did not work. Check the internet connection, then run the same line again. | Check your internet. Then paste the same line again. |
| The download was damaged, so nothing was installed. Run the same line again. | Paste the same line again. |
| The release lists no Windows program. Try again later. | Wait a while, then try again. |
| Agent Hub runs only on 64-bit Windows 10 or 11. | This computer cannot run Agent Hub. |
| Agent Hub is installed, but it did not start. Restart the computer: it starts when you sign in. | Restart the computer. Agent Hub starts when you sign in. |
| The install stopped: ... Run the same line again. If it stops again, see the install guide. | Paste the same line again. If it stops again, read this guide. |

If it stops again, come back to this guide.

### Agent Hub does not open

1. Look for the Agent Hub icon near the clock. See "The tray icon" below. Click it. Or right-click it, then click "Open Agent Hub".
2. Or type `http://127.0.0.1:7460` in your browser. The number can differ if another program uses 7460. Hold the mouse over the icon to see the right one, or run `agenthub status` in PowerShell.

## The tray icon

Agent Hub keeps running in the background. Its icon sits near the clock, at the right end of the taskbar. It may hide behind the small arrow "^". Click the arrow to see it.

![The tray icon near the clock, its colours and its menu](pictures/tray.svg)

The colours:

- Teal: running. The tooltip says "Agent Hub: Ready. Click to open".
- Teal with a blue dot: an agent is working.
- Teal with an orange dot: an agent needs you. The tooltip says "Agent Hub: An agent needs you. Click to open".
- Red with "!" in the bubble: a problem. Hold the mouse over the icon to read it. It says the next step, for example "Agent Hub: Not answering. Right-click, then Restart".
- Grey: starting or stopped.

Left-click the icon to open Agent Hub. Right-click it to open the menu:

- **Open Agent Hub**: opens the page in your browser.
- **Use another address**: appears when another program uses the address. Click it to pick a free one.
- **Restart**: stops Agent Hub and starts it again.
- **Quit Agent Hub**: stops Agent Hub. It starts again when you sign in to Windows.

## Uninstall

Open PowerShell as in step 1 and paste this line:

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

It asks two questions. Type `y` and press Enter to say yes, or `n` for no.

1. "Remove Agent Hub from this computer? (y/n)" Yes removes the program.
2. "Also delete your Agent Hub settings and chats? Your agent folders stay where they are. (y/n)" Yes deletes them. No keeps them, and a later install finds them.

Your agent folders always stay where they are.

## Linux

Open a terminal and paste:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

To uninstall:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Other languages: [Español](es.md), [Català](ca.md).
