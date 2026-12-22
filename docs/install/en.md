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

PowerShell first downloads Agent Hub. It takes a minute or two, and you only have to wait, with the window open:

![PowerShell with the download on its way](pictures/powershell-working.svg)

Then it looks like this:

![PowerShell when Agent Hub is ready](pictures/powershell-done.svg)

The window shows these lines in the language of Windows.

When you read "Agent Hub is ready!", your browser opens Agent Hub. The setup continues there, one step at a time. You can close the PowerShell window. Another day, find "Agent Hub" in the Start menu.

![The browser showing Agent Hub](pictures/browser.svg)

## Security notes

- Windows normally shows no warning for this install. If Windows asks anyway, click More info, then Run anyway.
- Your antivirus may check the new program for a while the first time. The start can then take a minute. Wait.
- If your antivirus blocks it, allow `agenthub.exe` in the antivirus, then run the line again.

## When something fails

The install stops with calm words, and says what to do. Your agents and your chats always stay as they were.

| Message | What to do |
| --- | --- |
| A line in red letters, and nothing from Agent Hub | Windows could not get the install itself. Check the internet. Then copy the line from the web page, paste it here and press Enter. |
| The download did not work. The internet may be off or weak, or something blocks it. | Check the internet. Then copy the line from the web page, paste it here and press Enter. |
| The download stopped before the end. | Check the internet. Then copy the line from the web page, paste it here and press Enter. |
| The place that keeps Agent Hub does not answer well right now. It is not your computer. | Wait a few minutes. Then copy the line from the web page, paste it here and press Enter. |
| The file did not arrive well. It was thrown away, and nothing was installed. | Copy the line from the web page again, paste it here and press Enter. |
| There is no room left on the disk of this computer. | Empty the recycle bin, or delete something big. Then copy the line from the web page, paste it here and press Enter. |
| Agent Hub is open, and it has to close first. | Right-click its icon near the clock and choose Quit Agent Hub. Then copy the line from the web page, paste it here and press Enter. |
| Another program holds the file. Often it is the antivirus, which looks at new programs first. | Wait two minutes. Then copy the line from the web page, paste it here and press Enter. |
| Windows or the antivirus did not let Agent Hub open. | If a notice shows, allow Agent Hub. Then copy the line from the web page, paste it here and press Enter. |
| Agent Hub is installed, but it did not start. | Restart the computer. Then copy the line from the web page, paste it here and press Enter. |
| Agent Hub is installed, but another program uses its address. | Right-click the icon of Agent Hub near the clock and choose Use another address. |
| Something unexpected happened. | Copy the line from the web page again, paste it here and press Enter. |
| Agent Hub needs 64-bit Windows 10 or 11, and this computer has another system. | This computer cannot run Agent Hub. |

If it stops again, come back to this guide. Send the grey line at the end, "If you ask for help", to somebody who knows computers.

### Agent Hub does not open

1. Find "Agent Hub" in the Start menu and open it. If something fails, it says what happened and gives you the button that fixes it.
2. Or look for the Agent Hub icon near the clock. See "The tray icon" below. Click it. Or right-click it, then click "Open Agent Hub".
3. Or type `http://127.0.0.1:7460` in your browser. The number can differ if another program uses 7460. Hold the mouse over the icon to see the right one, or run `agenthub status` in PowerShell.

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

Agent Hub starts when you sign in. On some systems it stops when you sign out of the computer.

To type `agenthub` in the terminal, the folder `~/.local/bin` must be in your `PATH`. When it is not, run `export PATH="$HOME/.local/bin:$PATH"`.

To uninstall:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Other languages: [Español](es.md), [Català](ca.md).
