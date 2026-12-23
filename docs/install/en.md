# Install Agent Hub

Agent Hub lets you manage your own AI agents and chat with them from any device. This guide installs it on Windows. For a Mac, go to [Mac, in testing](#mac-in-testing). A short Linux part is at the end.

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

1. Open the Start menu, then **Settings**, **Apps**, **Installed apps**. On Windows 10 the last one is **Apps & features**.
2. Find **Agent Hub** and choose **Uninstall**. On Windows 11 it is in the menu with three dots. On Windows 10, click the name first.
3. A window opens and asks two questions. Type `y` and press Enter to say yes, or `n` for no.

The questions:

1. "Remove Agent Hub from this computer? (y/n)" Yes removes the program.
2. "Also delete your Agent Hub settings and chats, and its daily copies on this computer? Your agent folders stay where they are. (y/n)" Yes deletes them. No keeps them, and a later install finds them.

Your agent folders always stay where they are.

If Agent Hub is not in that list, open PowerShell as in step 1 and paste this line. It asks the same.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

## Mac, in testing

Automatic tests ran Agent Hub on real Macs, but no person has tried it on one yet. Something may fail. If it does, tell us in the [issues](https://github.com/guplem/AgentHub/issues).

You need:

- A Mac with macOS 13 or newer, with an Apple chip or an Intel one. To see yours, open the Apple menu at the top left and choose About This Mac.
- An internet connection.
- About 5 minutes.
- No administrator password.

### 1. Open the Terminal

The Terminal is a window where you paste one line. Every Mac has it. Press Command and the space bar. A search box opens. Type `Terminal` and press Return. Command is the key with the sign ⌘, beside the space bar.

![The search box of a Mac with Terminal typed in it](pictures/spotlight.svg)

### 2. Paste the line on your Mac

Copy this line. Select the line below, then press Command and C.

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Click inside the Terminal window. Press Command and V. The line appears. Press Return. The window can be white or black.

![The Terminal with the install line pasted](pictures/terminal-paste.svg)

A newer Mac may say "Possible malware, Paste blocked". It can say this about any line that you copy from a web page, because a stranger could have sent it to you. Check that you copied the line above, with `github.com/guplem/AgentHub` in it. If you trust it, press Paste Anyway.

### 3. What you will see on your Mac

The Terminal first downloads Agent Hub. It takes a minute or two, and you only have to wait, with the window open:

![The Terminal with the download on its way](pictures/terminal-working.svg)

Then it looks like this:

![The Terminal when Agent Hub is ready](pictures/terminal-done.svg)

The window shows these lines in the language of your Mac.

When you read "Agent Hub is ready!", your browser opens Agent Hub. The setup continues there, one step at a time. You can close the Terminal. Another day, press Command and the space bar, type `Agent Hub` and press Return. It is also in the Applications folder inside your home folder.

![The browser showing Agent Hub](pictures/browser.svg)

### What your Mac may ask

- Your Mac may say that it added `agenthub` in the background. That is Agent Hub. Leave it on, so that it starts when you sign in.
- Your Mac may ask if `agenthub` can open a folder, such as Documents. Press Allow: your agents live there.
- Did you press Don't Allow? Open System Settings, then Privacy & Security, then Files & Folders. Find `agenthub` and turn the folder on.

### When something fails on your Mac

The install stops with calm words, and says what to do. Your agents and your chats always stay as they were.

| Message | What to do |
| --- | --- |
| A line that starts with `curl:`, and nothing from Agent Hub | Your Mac could not get the install itself. Check the internet. Then copy the line from the web page, paste it here and press Return. |
| The download did not work. The internet may be off or weak, or something blocks it. | Check the internet. Then copy the line from the web page, paste it here and press Enter. |
| The download stopped before the end. | Check the internet. Then copy the line from the web page, paste it here and press Enter. |
| The place that keeps Agent Hub does not answer well right now. It is not your computer. | Wait a few minutes. Then copy the line from the web page, paste it here and press Enter. |
| The file did not arrive well. It was thrown away, and nothing was installed. | Copy the line from the web page again, paste it here and press Enter. |
| There is no room left on the disk of this computer. | Empty the Trash, or delete something big. Then copy the line from the web page, paste it here and press Return. |
| Agent Hub is open, and it has to close first. | Restart the computer. Then copy the line from the web page, paste it here and press Enter. |
| Agent Hub is installed, but it did not start. | Restart the computer. Then copy the line from the web page, paste it here and press Enter. |
| Agent Hub is installed, but another program uses its address. | Close that program, or write this here: ~/.local/bin/agenthub port next |
| Something unexpected happened. | Copy the line from the web page again, paste it here and press Enter. |
| The newest version of Agent Hub has no file for Mac yet. It is not your computer. | Try again in a few days: copy the line from the web page, paste it here and press Return. |
| Agent Hub needs macOS 13 or newer, and this Mac has an older one. | Update macOS, if your Mac offers it: System Settings, General, Software Update. If not, this Mac cannot run Agent Hub. |

On a Mac, the key Enter is called Return.

If it stops again, come back to this guide. Send the grey line at the end, "If you ask for help", to somebody who knows computers.

If Agent Hub does not open:

1. Press Command and the space bar, type `Agent Hub` and press Return. If something fails, it says what happened and gives you the button that fixes it.
2. Or click its icon in the menu bar, then click "Open Agent Hub".
3. Or type `http://127.0.0.1:7460` in your browser. The number can differ if another program uses 7460. To see the right one, run `~/.local/bin/agenthub status` in the Terminal.

### The icon in the menu bar

Agent Hub keeps running in the background. Its icon sits in the menu bar, at the top right of the screen. Click it to open its menu.

![The icon in the menu bar, its colours and its menu](pictures/menu-bar.svg)

The first line of the menu says how it is, for example "Agent Hub: Ready". The colours say the same:

- Teal: running.
- Teal with a blue dot: an agent is working.
- Teal with an orange dot: an agent needs you.
- With "!" in the bubble: a problem. The first line of the menu says which one.
- Grey: starting or stopped.

The menu:

- **Open Agent Hub**: opens the page in your browser.
- **Use another address**: appears when another program uses the address. Click it to pick a free one.
- **Restart**: stops Agent Hub and starts it again.
- **Quit Agent Hub**: stops Agent Hub. It starts again when you sign in to your Mac.

A laptop sleeps when you close its lid, and then your agents wait. To use them from your phone, turn on "Keep this computer awake" in Agent Hub, in Settings, "This computer". Then leave the lid open.

### Uninstall it from your Mac

Open the Terminal as in step 1 and paste this line:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

It asks two questions. Type `y` and press Return to say yes, or `n` for no.

1. "Remove Agent Hub from this computer? (y/n)" Yes removes the program.
2. "Also delete your Agent Hub settings and chats, and its daily copies on this computer? Your agent folders stay where they are. (y/n)" Yes deletes them. No keeps them, and a later install finds them.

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
