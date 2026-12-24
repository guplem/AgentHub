# Agent Hub: product brief

This file records what the owner decided. Change it only when the owner decides something new.

## The problem

Many non-technical people have learned to build their own agents as folders, with the tutorial at `triunitystudios.com/blog/your-first-agent/`. They use them through a general chat app (Claude, ChatGPT, Antigravity). They ask for three things that those apps do not give them: use from the phone, an interface made for their agents, and safety for their data.

## The answer

A program runs on the person's computer, starts with it, and serves a web app. The computer stays on at home and works as the server. The person opens the web app on that computer, or on a phone, and manages every agent there.

The focus is the management of several specialised agents. It is not a personal assistant: no calendar, no tasks, no cases.

A personal assistant can still be one of the agents. The owner decided on 2026-12-22 that Agent Hub offers one, ready-made, as the suggested first agent: a standard folder with a memory, whose instructions come from Eva. The app itself gets no feature for it.

## An agent

An agent is any folder. A new agent that Agent Hub creates has:

- `AGENTS.md`: who the agent is, its goal, how it behaves, and the list of its skills with their paths.
- `CLAUDE.md`: one line, `@AGENTS.md`.
- `memory/`: what the agent remembers.
- `skills/<name>/`: one procedure each, with `SKILL.md`, scripts and example outputs.
- `exports/`: what the agent has made for the person.
- `index.html` (optional): the agent's own panel.

Compatibility:

- Agent Hub also reads the older layout of the tutorial: `data/` as memory, and skills in `.agents/skills/`, `.claude/skills/` and `.claude/commands/`.
- No AI app finds a root `skills/` folder by itself. So Agent Hub keeps pointer files in `.agents/skills/<name>/SKILL.md` and `.claude/skills/<name>/SKILL.md`: name, description, and one line that says to follow `skills/<name>/SKILL.md`. The agent then also works in the vendor's own app. When the organisation of the person blocks those folders, Agent Hub skips the pointers and shows no error.
- A folder with no `AGENTS.md` gets a warning that the person can ignore.
- A real agent that must work unchanged: a job-search agent that has only `CLAUDE.md`, `.claude/commands`, hooks, and outputs in Markdown, HTML, PDF and XLSX.

## The AI behind an agent

Four engines, each driven through the vendor's own program, which keeps its own login:

| Engine | Interface |
|---|---|
| Claude Code | Claude Agent SDK, on the login that the installed program has: a Claude subscription (Pro or Max), a Console account or an API key |
| ChatGPT | `codex app-server` |
| Antigravity | `agy acp` (Agent Client Protocol) |
| Pi | `pi --mode rpc`, for OpenRouter and API keys |

Agent Hub installs the program, guides the login, and checks that it works.

**Claude subscriptions.** The owner decided on 2026-12-22 that Agent Hub works with a Claude subscription, as Eva does. The reason: Agent Hub does not replace Claude Code. It starts the person's own installed Claude Code, unchanged, on their own computer, and only organises agents around it. The program does the login and keeps it; Agent Hub never holds a token.

Anthropic's terms, read on 2026-12-21, are not clear-cut here. The Claude Code page "Legal and compliance" says that Anthropic does not permit third-party developers to offer Claude.ai login in their own applications, or to route requests through plan credentials on behalf of their users. The same page says that this does not prevent an end user from signing in to the unmodified Claude Code with their own subscription. Read the page again before a change to the Claude login.

## Permissions

- Inside its own folder, an agent acts without asking.
- Outside it, the agent asks. Each question offers "Do not ask again" for that kind of action, for that agent.
- Each agent has a "full trust" switch in its settings.
- Do not obstruct the person. Security matters less here than flow.

## Screens

- **Setup:** fully guided, in five parts with few steps each. The question about a safe place comes before the first agent, and new agents go there (decided on 2026-12-22).
  - **One thing at a time** (decided on 2026-12-22, after the owner opened the first release): the screen shows only what to do now, large and in the middle. One question, at most one short line, one main button. The map of the parts is small, at the edge. Nothing to read stands beside the step.
  - **Inspiration only when there is nothing to decide:** a welcome screen at the start of a new setup, and the wait of a long step. There a small example plays by itself: a person asks, the agent answers, a finished sheet lands. At the first agent the examples are the choices (a class helper, gym routines, recipes, knot bracelets, invoices, exam correction, appointments). Avoid medical diagnosis as an example.
  - **The AI:** the question fits the computer. One AI is ready: use it. Several: choose between those. None: "Which AI do you use already?", with Claude, ChatGPT, and Antigravity for a person who has none. Pi waits behind "More options".
  - Every part but the AI can wait. A long step shows that it is alive. An error says what happened and what to do.
- **Home:** a grid in the middle of the window, with no menu beside it: the chat with no agent first, then each agent with its unread marks and a "working" state, then the ways to create an agent or add a folder. The name of the app at the top left leads here from anywhere, the settings are at the bottom right, and the help at the bottom left (the owner chose this on 2026-12-24).
- **An agent:** the list of chats at the side. Tabs for the panel, the chat and the files. The files view marks each kind with its own icon: the agent's information, its memory, its procedures (the word of the app for a skill: the owner found "habilidad" unclear), its exports. A tap on a skill in the chat puts it in the message, and the person sends it.
- **Chat:** the same chat with the AI and no agent, for a general question. A new one says that it uses none of the agents, and leads to them. The backups do not copy these chats.
- **Intelligence** (the owner asked for it on 2026-12-24): the box to write lets the person pick basic, normal or maximum for each message, with what each one costs and is good for. It names no model. Normal is what the AI does by itself, and every new chat starts with it, so nobody spends more without knowing.
- **Create an agent:** the person picks the place on the computer, then a chat with a prepared prompt finishes the agent. A ready-made agent (a template) can be suggested first, never forced, and not when the person already has one like it.
- **Agent settings:** name, colour, engine, trust, backup.
- **The logo of each AI** stands beside its name wherever the person chooses one or sees its state (decided on 2026-12-22). It names the product and suggests no link with its vendor. The website does not show them.
- **Settings:** everything from setup, changeable. A red mark shows when something is broken, with a guided fix.
- **Other devices:** the address in large type, copy and share buttons, and a QR code.
- **Help:** short pages.
- Notifications when a chat finishes. Unread marks. No notifications page.

Style: "Cercano": soft, rounded, large type, light shadows, Nunito. Light and dark themes that follow the system. Each agent has its own colour.

Languages: English, Spanish and Catalan, chosen from the device.

## Access from other devices

- On the same computer, the person uses the local address, which is fastest.
- From outside, Tailscale, with a guided setup on the computer and on the phone, and pairing with a code or a QR code.
- The web app installs on the phone as an app (PWA). Native Android and Windows apps may come later.

## Several people, one computer

The owner decided on 2026-12-23 to add profiles, because many homes have one Windows account for everybody, or one computer that stays on.

- It is an option in the settings. The setup never asks about it, and a person who is alone sees no more than one line.
- **Of each profile:** the agents, the chats, the backups, the paired devices and the notifications, with its own address and QR code.
- **The same for all:** the AI and its account, Tailscale, the updates, and the settings of the computer.
- The person who creates the second profile gives their own a name, and may choose a password for it. The password closes the profile on the computer. A phone never needs it.
- Agent Hub says what a profile is not: it hides no files from someone who uses the same account of the computer.
- The first profile cannot be removed. When another one is removed, the folders of its agents and its backups stay.

## The port

- The default port is 7460. Eva uses 7420 and Galaxy uses 7433.
- At install, when the port is taken, Agent Hub picks the next free one and keeps it. The port never changes by itself after that, because people bookmark the address.
- When the port is taken at a later start, Agent Hub shows a clear error in the tray icon and explains how to change the port.

## Backups

- **Folders:** the person picks one or more folders: a second disk, a Google Drive, OneDrive or Dropbox folder, a network folder. Each gets a live copy of every agent, updated shortly after each change, replacing the earlier copy. A `history/` folder beside it gets one compressed copy per agent per day, for the last 14 days.
- **A folder that a cloud program keeps online** (Google Drive, OneDrive, Dropbox) already protects the agents in it. The owner decided on 2026-12-22 that Agent Hub takes the place of an agent into account. Such an agent gets no second copy in the same cloud. It still gets a daily copy, because the program also copies a mistake. That copy stays on this computer. Its chats, which live outside its folder, go to the cloud place that the person picked.
- **Where the agents live:** in a cloud folder the person can choose to keep the agents there. When Agent Hub cannot tell whether a program keeps a folder online, it asks. A folder that already holds agents, or a backup, offers to use or restore them: that is the way to a new computer. Agent Hub never moves an agent by itself.
- **Honest words:** each agent says what protects it. A copy on the same disk is allowed, and Agent Hub says that it does not help when the disk breaks. An agent that lives directly on the backup disk is not protected. When the person adds a folder, Agent Hub says at once whether it has a backup.
- Agents may live in a backup place, but never inside `Agent Hub Backup/`.
- **GitHub:** a private repository, with a guided setup that starts from creating the account. It is optional, and the setup offers it after the folder.
- Backups can be switched per agent, with one general switch.
- **Restore:** a simple "Restore an agent from a backup" action, which also moves agents to a new computer.

## The desktop

- Windows first, then Linux, and macOS too. The owner decided on 2026-12-22 to support macOS, as good as on Windows and Linux. It is "in testing" until a person has tried it on a real Mac.
- Starts at login with no window and no administrator rights. A supervisor restarts it after a crash. Only one instance runs.
- An icon in the tray on Windows, and in the menu bar on a Mac, shows the state: starting, running, working, needs you, stopped.
- An option keeps the computer awake.
- The executable has its own icon.
- Install: one line in the README, for PowerShell or the Terminal, plus a guide with pictures for people who have never opened either.

## Development

- Red-green TDD, one folder per feature, `bun run check` as the gate.
- Pull requests merge by themselves when the checks pass. Each merge to `main` publishes a signed release.
- Installed copies update themselves when no chat is working.
- A person asks a cloud session for a change, and the `make-change` skill takes it from issue to release.

## Where the parts come from

Two sibling projects of the owner hold working code for most of this:

- **Eva** (`guplem/eva`): the engine port and the Claude and Pi adapters, Tailscale access, device login, QR, web push, signed self-update, the supervisor, autostart, the Windows tray, the guided Claude login, the sandbox for embedded pages.
- **Galaxy** (`Galtea-AI/galaxy`): the layout with one folder per feature, the event stream, the check scripts, the release on each push.

Copy modules, not the whole of either.
