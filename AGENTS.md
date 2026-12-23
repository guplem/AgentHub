# Agent Hub

A local server with a web app that lets non-technical people manage folder-based AI agents and chat with them from any device. `docs/product.md` is the product brief: read it before any product decision.

## Who uses it

Teachers, physiotherapists, students: people who do not know computers or AI well. Every screen must be clear to them. Use few words, one step at a time, visible progress, and errors that say what to do next. Never show a technical term without need.

## Status

The base exists: the server, the web shell and UI kit, the check gate and CI. The features come next, each in its own folder. When you add the first code of an area, also add its section to this file.

## Layout

- `src/shared/` zod schemas and types that cross the wire. Imports nothing of ours.
- `src/server/http/` router, Host/Origin guard, event bus, WebSocket `/api/events`.
- `src/server/state/` data home paths, atomic file writes, the JSON store.
- `src/server/platform/` build info, and the code that touches the system: the lock, the port, the exit codes, the activity registry, and `runCommand` (`command.ts`), which starts a program on Windows and Linux.
- `src/server/engine/` the engine registry, `FakeEngine`, `runGuardedTurn`, and later one folder per real adapter. `src/shared/engine-port.ts` and `engine-events.ts` hold the port.
- `src/server/services.ts` the `Services` that every server feature receives. `src/server/app.ts` wires them.
- `src/server/features/<name>/index.ts` one server feature. `features/index.ts` lists them.
- `src/server/cli/commands/<name>.ts` one `agenthub` command. `commands/index.ts` lists them.
- `src/web/app/` the shell, router, preferences (theme, language), API and event clients. `src/web/app/ui/` the UI kit. `src/web/app/i18n/` the catalogues.
- `src/web/features/<name>/index.tsx` one web feature. `features/index.ts` lists them. `/kit` shows every kit component.
- `src/shared/agent-colors.ts` the agent colours. `docs/design/` the Cercano mockup.
- `assets/icon/` the app icon source, the Windows `.ico` and the Mac `.icns`. `bun run icons` makes the raster files from the SVG.
- `src/server/main.ts` is the binary entry.
- `site/` the public website, apart from the app.
- `test/unit/` mirrors `src` and `scripts`. `test/repo/` checks the repository itself. `test/e2e/` holds the demo server, the Playwright specs (`*.e2e.ts`) and the named screens (`screens/`).

## Server

- The server listens only on `127.0.0.1`, port 7460 (`AGENTHUB_PORT`). Every `/api` request and the event socket pass the Host/Origin guard (`src/server/http/guard.ts`). Add a host only through `services.allowHost("name:port")`, as the Host header names it. The page and its scripts are served to any host, because Bun serves the bundle before any code of ours runs; they hold no data, so keep every piece of data behind `/api`.
- Give every `Bun.serve` with a fixed port `reusePort: false`. With `development: false`, Bun lets two programs share a port, and each gets some of the requests.
- The data home is `AGENTHUB_HOME`, else `%APPDATA%\AgentHub` on Windows and `~/.config/agenthub` on Linux and macOS. Read paths from `services.paths`, never build them by hand.
- Store data with `services.store(name, schema, initial)`. It writes atomically and runs updates one after another. Name the store after your feature.
- Features start in the order of their names. Never rely on another feature having started.

### Add a server feature

1. Create `src/server/features/<name>/index.ts` that exports `feature: ServerFeature` with `name: "<name>"`.
2. Add one line to `src/server/features/index.ts`, sorted by name. `test/repo/registries.test.ts` fails when you forget. Git merges the registries with `merge=union` (`.gitattributes`), so two branches that add lines keep both.
3. Build routes with `get`, `post(path, schema, handler)`, `put`, `patch` and `del` from `src/server/http/router.ts`. Answer with data; throw `HttpError` for an error.
4. Reach another feature only through its `index.ts`. `bun run arch` fails otherwise.

### Add an event

Declare it with `defineEvent(type, schema)` in a file of `src/shared`, named `<feature>.<what>`. Publish it with `services.bus.publish`. The page receives it over `/api/events`.

### Add a CLI command

Create `src/server/cli/commands/<name>.ts` that exports `command: Command`, and add one line to `commands/index.ts`. The command gets the arguments after its name and returns the exit code.

## Rules

- **Every change follows the `make-change` skill**, however small: issue, branch, failing test first, pull request, review by sub-agents, auto-merge. Only the person can tell you to skip it.
- **Work test first (red-green).** Write a failing test, make it pass, then clean up. A bug fix starts with a test that reproduces the bug. Visual code with no logic is exempt: keep it thin and move logic into a module that a test can reach.
- **`bun run check` is the gate.** It must pass before every push. It runs types, eslint, prettier, the layer rules, the file size check, the texts check, the commit titles, dead code (knip) and the unit tests. Lefthook runs the fast part before each push. CI runs it in the `gate` job, the unit tests on Windows in the `windows` job, the browser specs in the `e2e` job, every screen in Spanish and Catalan in the `languages` job, and the `check` job fails when any job it needs failed. `main` requires `check`: add each new CI job to its `needs`. The checks on a Mac run in a workflow of their own (`macs.yml`), only in a pull request. The job `macs` of `checks.yml` watches them (`scripts/watch-macs.ts`): with no free Mac within 5 minutes it passes with a warning, and it fails when a job ran on a Mac and did not pass. Put a new job for a Mac in `macs.yml`, with `macos` in its name, and never let a check wait for a Mac itself. Fix every failing check, also one that your change did not cause, in its own commit. Treat a flaky test as a bug.
- **Never push to `main`.** A ruleset refuses it. Never bypass the ruleset.
- **Write every commit title as a conventional commit.** Follow the `write-commit` skill. The titles will pick the release version.
- **Keep the code modular.** One folder per feature. A feature reaches another feature only through its public entry file. Put a type that crosses the wire in a shared schema.
- **Keep every file small enough to read in one sitting.** Split a file before it passes about 400 lines; `bun run size` fails past 400 (tests are exempt).
- **Never handle a person's AI credentials.** Start the vendor's own program (`claude`, `codex`, `agy`, `pi`) and let it use its own login.
- **Write every text that a person reads in three languages:** English, Spanish and Catalan. Never put such a text directly in a component.
- **Code that starts a process or touches a path must work on Windows, Linux and macOS.** Windows is the main system of the users. Never treat "not Windows" as Linux. Compare two names with `nameKey` (`src/server/platform/same-name.ts`): Windows and a Mac ignore capitals, and a Mac also ignores how an accent is written.
- **Never capture or commit a person's real data.** Use example data.

## Words of the app

Each thing has one name in each language. A title may be a friendly sentence, but the noun stays the same. `test/repo/glossary.test.ts` fails on a name of the last column.

| Thing | English | Spanish | Catalan | Never |
|---|---|---|---|---|
| The brain of the agents | the AI | la IA | la IA | AI program, programa de IA, programa d'IA |
| To enter an account | sign in, sign-in page | iniciar sesión | iniciar sessió | log in, login, iniciar la sessió |
| A phone or computer that opens Agent Hub | other device, other devices | otro dispositivo, otros dispositivos | un altre dispositiu, altres dispositius | your devices |
| The copy in another place | backup | copia de seguridad | còpia de seguretat | safe copy |
| Where a backup goes | place | lugar | lloc | sitio |
| To get an agent from a backup | restore | recuperar | recuperar | bring back, restaurar |
| To use an agent that has a folder | add a folder I already have | añadir una carpeta que ya tengo | afegir una carpeta que ja tinc | use a folder |
| What an agent knows how to do | skill | habilidad | habilitat | |
| What an agent has made | results, "Made for you" | resultados, "Hecho para ti" | resultats, "Fet per a tu" | |
| The settings page | Settings | Ajustes | Configuració | |
| The button after a failure | Try again | Volver a intentar | Torna-ho a provar | Reintentar, Volver a probar |

- Say "phone" (móvil, mòbil) only for something that happens on a phone. The place in the app is "Other devices".
- Spanish says "tú", European Spanish: ordenador, móvil, archivo. Its buttons use the infinitive (Guardar, Abrir).
- Catalan says "tu", central Catalan: ordinador, mòbil, fitxer. Its buttons use the imperative, as Catalan programs do (Desa, Obre, Cancel·la).
- Write each language as a person would say it. Never translate word by word.

## Writing

Write docs, issues, pull requests and commit messages in English, in short sentences with common words. Lead with the answer. Explain a term on first use. Do not use em dashes.

## Skills

The skills live in `.agents/skills/`. Each has a pointer file in `.claude/skills/` with the same name and description, because Claude Code finds skills only there. `test/repo/skills.test.ts` fails when the two folders differ. Edit a skill in `.agents/skills/`, and keep its pointer in step.

- `make-change`: the procedure for every change.
- `create-issue`: how to write an issue that an agent can implement.
- `write-commit`: commit shape and titles.

## GitHub

- Labels: `auto-developing` (an agent works on it now), `waiting-for-human-check` (an agent wrote it, no person checked it), `requires-human-intervention` (only a person can do the next step).
- The ruleset "Requirements for merge" on `main` requires a pull request, the `check` job, and no force push. It asks for zero approvals: the checks and the sub-agent reviews are the review. `.github/rulesets/requirements-for-merge.json` is its copy: change both together.
- Pull requests merge with a merge commit, through GitHub auto-merge.
- Three repository settings live only in GitHub, under Settings, General, Pull Requests. The owner set them by hand: only merge commits are allowed, auto-merge is allowed, and a merged branch is deleted. An agent session cannot change them or the ruleset. When one must change, give the owner the steps.

## Engines

- The port is Eva's shape (`src/shared/engine-port.ts`): `runTurn` streams `EngineEvent`s and ends with exactly one `turn_finished` or `turn_failed`; `requestApproval` and `askQuestions` wait for the person. Never handle a person's AI credentials: an adapter starts the vendor's program, which keeps its own login.
- An adapter sends `session_started` as soon as it knows its conversation id. Run every turn through `runGuardedTurn` (`src/server/engine/turn.ts`). It numbers the events (`seq`), adds the single end event when an adapter forgets it or throws, and ends the turn as `stopped` when the request's signal aborts, even if the adapter ignores it.
- A failed turn tells the page what to do through two codes: `loginExpired`, and `limit` (`EngineLimit`): "wait" for a plan that is used up, with `until` when the program says the time, and "credit" for an account with no money left. An adapter uses the program's own codes first, and `limitOf(words)` (`src/server/engine/limits.ts`) where the program only gives words. The vendor's words stay in `reason`, which the chat shows under "What happened".
- An adapter maps each tool that acts outside the agent's folder to an `ActionKind` (`src/shared/engine-events.ts`) and calls `requestApproval`. The core answers that call by itself for full trust or a saved "Do not ask again" (per agent and kind); the adapter never stores those choices.
- The permissions policy is shared by every engine (`src/server/engine/permissions.ts`, pure functions): `isInside(folder, path)` and `commandStaysInside(folder, command)` tell an adapter whether an action stays in the agent's folder (then it runs without asking); otherwise the adapter calls `requestApproval` with an `ActionKind`. The chat code answers that call with `approvalGate(services).answer(agent, request, ask)` from the `engines` feature: full trust or a remembered kind allows at once, else `ask` shows the question; an allowed answer with `remember` is kept per agent and kind in the `engines.permissions` store. `GET` and `DELETE /api/engines/permissions/:agentId` read and clear an agent's remembered kinds.
- `services.engines.get(name)` gives an engine. With `AGENTHUB_ENGINE=fake`, every name gives `FakeEngine`, whose prompt picks the steps: "tool", "error", "notice", "approval", "question", "login", "limit", "credit", "fail", or a plain reply.
- Every engine describes its own setup in `port.setup` (`EngineSetup`, `src/shared/engine-setup.ts`), in words that name no vendor:
  - `detect()`: installed, version, logged in. Quick, no turn.
  - `install(progress, signal)`: installs the program for this user, with no administrator rights. Report `downloading` (with a percent when known), `installing`, `checking`. Throw `SetupError(problem, detail)` on failure.
  - `login(show, signal)`: a guided login as steps that the page draws: `choose` (options), `open-url` (an address, maybe a `code` to type there, then `wait` or `paste`), `enter-key`, `waiting`, `done`, `failed`. Call `show` with each step; take the person's answers in `advance(input)`, which resolves once the next step is shown. The core passes only an answer that fits the step, one at a time, and ends a login after 15 minutes. A wrong code or key shows the same step again with `problem: "wrong-code"`, or `"expired"` when the code is used up and the page must give a new one. Set `where: "this-computer"` on an `open-url` step that only a browser on the computer can finish. Show `failed` when the program ends first. The vendor's program does the login and keeps the credential: a key may pass through `advance` to the program, but never log or store it.
  - `logout()` (optional): removes the program's login, to change account.
  - Validate is the same for every engine: the `engines` feature runs a one-line turn in an empty folder.
  - Errors cross the wire as a `SetupProblem` code; the page says it in the person's language.
- The `engines` feature (`src/server/features/engines/`) serves the setup: `GET /api/engines` (every engine, its state and the default), `GET /api/engines/:name`, `POST .../install`, `POST .../login`, `POST .../login/advance`, `DELETE .../login`, `POST .../logout`, `POST .../validate`, `PUT /api/engines/default`. A page trusts `status` over an old `done` login step. Every change goes out as `engines.changed` with the whole `EngineInfo`. With the fake engine, `POST .../fake-reset` sets an engine's scripted state, such as not installed, for the demo and the captures.
- The fake setup shows one style of login per engine name: `claude-code` asks for the account, opens an address and takes the pasted code, `codex` shows a code to type on the page, `antigravity` waits for the browser, `pi` lets the person choose a provider and paste a key. A code or key `wrong` is refused.
- Claude Code (`src/server/engine/claude-code/`): turns through the Claude Agent SDK, pointed at the installed `claude` (`pathToClaudeCodeExecutable`), in the agent's folder, with the agent's and the person's settings. `canUseTool` applies the shared policy (`tools.ts` maps each tool); full trust uses `bypassPermissions`. A turn runs on whatever login the installed program has: a Claude subscription (Pro or Max), the Anthropic Console, an API key or a cloud provider, and `detect` counts each of them. The login from the page asks which account the person has, subscription first, then runs the program's own `claude auth login --claudeai` or `--console` in a pseudo-terminal (`src/server/platform/terminal.ts`, plain pipes where a system has none), shows its address and passes the pasted code on. The program keeps the login: never read, store or copy its token, and never use `claude setup-token`, which hands one out. `claude` ends when it refuses a code, so `login.ts` starts it again for a new address. A limit of the plan ends the turn with the `limit` code; with extra use turned on, the turn goes on. The owner decided on 2026-12-22 to support subscriptions (`docs/product.md`, "The AI behind an agent"). Install runs Anthropic's own installer, with no administrator rights.
- ChatGPT (`src/server/engine/codex/`): one `codex app-server` per turn, OpenAI's interface for custom clients (JSON messages, one per line). The sandbox `workspace-write` lets a command work freely in the agent's folder; what wants to leave it arrives as a request, and the person answers it (`approvals.ts`). A request can come with no reason, so every command asks, but a plain delete inside the folder. Reads outside the folder do not ask. Full trust uses `danger-full-access` and says yes to every request. A model asks questions in two ways: a request that waits, or a message with `questions`, whose answer joins the turn (`turn/steer`) or starts the next one. On Windows with no Codex sandbox set up, the thread uses `unelevated`, which needs no administrator. The login shows a link to open in a browser of this computer; with no browser there, it shows a code for any device, which the person must first allow in their ChatGPT security settings.
- Antigravity (`src/server/engine/antigravity/`): one `agy acp` per turn, with the Agent Client Protocol (ACP). `acp.ts` is the ACP client; it names no vendor, so another ACP program can use it. Google's Antigravity terms (section 6) permit another interface over the unmodified program with its own login. It asks before each command and edit, and the shared policy or the person answers (`map.ts`); it never asks about a web search or a file in the system's temporary folder; a write to its own settings (`.agents/` outside `skills/`) asks too. Full trust starts it with `--dangerously-skip-permissions`. It tells an error of its service as a message ("agent executor error") and then ends the turn as if all went well: `map.ts` turns that into a failed turn. The login is `agy acp --login`: an address for any device, then a code to paste.
- Shared code for an adapter whose program sends messages: `push-turn.ts` (events, approvals, questions and the stop of one turn), `installer.ts` (find a program, run the vendor's install script), `login-memory.ts` (offer the login again after the service refused it), `words.ts` (short lines and paths), `src/server/platform/pipe-process.ts` (a program with lines in and out) and `json-rpc.ts` (requests both ways).
- Pi (`src/server/engine/pi/`): one `pi --mode rpc` per turn, in the agent's folder, with its conversation in `<home>/engines/pi/sessions/<id>.jsonl`. Pi has no permission questions, so Agent Hub writes two extensions to `<home>/engines/pi/extensions/` and loads them with `-e`: the approval extension sends a `confirm` dialog before each tool call, which the shared policy answers (`tools.ts`), and `question-tool.ts` adds AskUserQuestion. The login runs pi's own login through `login-command.ts` (`/agenthub-login list`, `login <provider> <oauth|api_key>`): the page chooses a provider, then sees pi's links, codes and questions. Pi saves the login in its own `auth.json`. Agent Hub never logs in to Anthropic through pi. `extensions.ts` keeps the extension files as text for the single executable; a test keeps their names equal.
- Shared adapter helpers: `questions.ts` (AskUserQuestion in the port's words), `channel.ts` (one ordered event queue), `permissions.ts` (`ToolAction`).
- On a Mac, a program is also looked for in the folders of Homebrew and npm (`macProgramFolders`). The installer of Pi asks its questions only in a terminal, so `pi/install-mac.ts` runs it in one and answers. `bun scripts/smoke-ais.ts` installs all four with the short `PATH` of a start at sign-in. The workflow `ais.yml` runs it on Macs, and is no part of `check`, because it needs the servers of the vendors.
- Add a real adapter in `src/server/engine/<name>/index.ts` that exports an `EngineAdapter`, list it in `src/server/engine/adapters.ts`, and run `engineContract` (`test/unit/server/engine/contract.ts`) from its test file. Shared process code (start a program on Windows and Linux) goes in `src/server/platform/`.

## Agents

- An agent is a folder (`docs/product.md`, "An agent"). `src/shared/agents.ts` holds its schema, the routes' bodies, the error reasons and the event `agents.changed`, which carries the whole list.
- Another server feature reaches agents only through `agentsOf(services)` from `src/server/features/agents/index.ts`: `list`, `get(id)`, `detail(id)` (layout and skills) and the changes. Removing an agent only takes it off the list; its folder stays.
- Reading a folder (`folder.ts`) knows the standard layout and the older one: `AGENTS.md` or only `CLAUDE.md`, `memory/` or `data/`, the Spanish and Catalan names of the memory and the results (`memoryFolders` and `resultFolders` in `src/shared/agents.ts`: use those lists, never a name by hand), skills in `skills/`, `.agents/skills/`, `.claude/skills/` and `.claude/commands/`.
- `sync.ts` keeps the pointer files in `.agents/skills/` and `.claude/skills/` and the marked skills block of `AGENTS.md` in step with `skills/`. It never overwrites a file that it did not write, and it stays silent when the folder refuses writes. Call `detail(id)` after a change to the skills.
- The files of an agent: `GET /api/agents/:id/files?path=` and `GET /api/agents/:id/file?path=` (`&download=1`). Every path goes through `inside.ts`, which refuses anything that leaves the folder, also on Windows and through links. Build a file's address with `fileUrl` (`src/shared/agent-files.ts`). The page never shows a technical name: `shownName` and `folderName` (`src/web/features/agents/files/logic.ts`) give the same plain name in the list, the page of the file and the chat.
- **A ready-made agent (a template)** is one folder in `src/server/features/agents/templates/`, such as `personal-assistant/`. It holds the agent's files as text in the three languages, its look, its card and its first message (`types.ts`). Every template has a memory, a panel and at least two skills. To add one: make the folder, add its line to `templates` in `templates/index.ts`, and the tests, the suggestion and the creation take it from there. Import each file `with { type: "text" }`, so the single executable carries it. Name the instructions `instructions.md` there, so that no coding tool reads them as rules for this repository. In them, `{{name}}`, `{{skills}}` and `{{panel}}` are blanks that Agent Hub fills. Promise nothing that an agent cannot do, such as writing first at a set time.
- `GET /api/agents/templates` gives each template and `have`: whether the person already has an agent like it. A comment at the end of `AGENTS.md` marks a folder made from a template, in any language and also after a restore; `lookAlike` finds the others. `SuggestedAgent` shows the first one that the person does not have. An agent made from a template keeps `firstMessage`, which `afterCreate` of the chats puts in the first chat.
- The demo agents live in the temporary home, under `Computer/Documents/Agents`.

## Panels

- An agent's `index.html` is its panel: the first tab of the agent page, open by default. The `panels` feature (`src/server/features/panels/`, `src/web/features/panels/`, `src/shared/panels.ts`) shows it. An AI wrote it, so it is untrusted.
- `POST /api/agents/:id/panel` gives an address, `/panels/<token>/`, for one agent. The token is random, lives 15 minutes, and the page renews it. A sandboxed page has the origin "null" and sends no cookie, so the token is its only key. A feature serves such addresses through `tokenPages` (`src/server/http/token-pages.ts`).
- The panel runs in `<iframe sandbox="allow-scripts">`, and the same rule is in the policy of each answer (`policy.ts`), which lets it reach only its own token's address. The app's page has `frame-src 'self'` (`src/web/index.html`), so the panel cannot take its frame to another site. Never add `allow-same-origin` or an outside address: a panel can read the person's files.
- It reads the files of its folder through `inside.ts`, but no hidden file or folder (`find.ts`). It writes nothing.
- `agent-hub/theme.css` (`theme.ts`, `panel.css`) gives it the page's own tokens in the scale of the page (`scale` when the panel opens), `--agent-bg` and `--agent-ink`. A new agent's `AGENTS.md` names its classes (`texts.ts`): keep both in step.
- The server looks each second at the files that an open panel read, and `panels.changed` makes the page load it again.
- The token ends when the person removes the device that opened it: `services.revokedOf(request)` tells that for anything that outlives its request.
- Agent Hub adds one script as the first code of the panel (`panel-script.ts`). It tells the height and a failure of the panel's code, and takes WebRTC and inner frames away, because no policy stops WebRTC in Chromium. The policy says nothing about WebRTC: a browser that does not know the rule writes an error at each load. A page that tries hard may still get around the script, so a panel is never a safe place for code from a stranger.
- The page hears three messages (`PanelMessage`): `agenthub.height` and `agenthub.problem` from that script, and `agenthub.chat`, which opens a new chat with an unsent text, only after a tap in the panel. Within 5 seconds of a tap elsewhere in Agent Hub, the panel must also hold the focus.
- A changed panel loads behind the one that shows, and takes its place once it is quiet (`use-settle.ts`), so the page does not jump. The waiting frame is transparent, not hidden: a browser does not draw a hidden frame.
- To open a chat with a prepared text from another feature, call `prepareChat(agentId, text)` of the chats feature and go to the address that it gives.

## Chats

- The `chats` feature (`src/server/features/chats/`) keeps one file per chat in `state/chats/<id>.json` and runs its turns. `src/shared/chats.ts` holds the schemas, `src/shared/chat-changes.ts` the changes: the server and the page both apply each `ChatChange` with `applyChange`, so they always show the same chat.
- `manager.ts` holds the rules: one turn at a time per chat; a message that comes during a turn waits in `queue` and joins the next turn; a message id runs once; after a failure, a stop or an interrupted turn nothing starts by itself. The messages that wait stay in sight: the next message or a retry takes them along, `POST /api/chats/:id/queue` sends them, and `DELETE /api/chats/:id/queue/:message` takes one back. A message that comes after the stop is a new wish, so it runs. `turn.ts` runs one turn and its cards; `recorder.ts` turns engine events into blocks; `recover.ts` repairs a chat after a crash; `deps.ts` is what a test replaces.
- A card (approval or questions) comes only from the port's `requestApproval` and `askQuestions`, never from the `approval_needed` event. The first answer counts, from any device; a card waits 24 hours at most.
- A page reads `GET /api/chats/:id`, which gives the chat and its place in the event stream (`seq`), then applies the `chats.updated` events with a higher `seq`. `chats.listed` and `chats.removed` keep the list.
- An engine that does not hold the conversation (the agent changed its AI, or the engine lost it) gets the earlier conversation as text (`prompt.ts`).
- The backups reach the chats only through `chatArchive(services)` (`archive.ts`). `copies` gives a file per chat in `state/chat-copies/`, without what belongs to this computer (`forBackup`), so reading a chat or a running turn makes no new copy. `hold` keeps the chats of a backup hidden, with a mark in their folder, until `show` or `drop`; after a power cut, the next start shows them when their agent is there, and else removes them. A chat from a backup starts a new conversation with the AI, with the earlier one as text.
- A chat takes its name from its first message by simple rules (`title.ts`). Never ask an AI for it: that would use up the person's plan, or cost money.
- `GET /api/agents/:id/chats/search?text=` finds the chats that hold every word (`search.ts`). The list offers it from nine chats on.
- An engine describes a step with an English line of a fixed form ("Read memory/class.md", "Run: ..."). `steps.ts` on the page, with the texts in `steps-messages.ts`, turns it into plain words in the person's language, with the file or the command as small text. Keep a new engine to those forms.
- The buttons of the skills show only while nothing waits for the person: no question, problem or message. A draft with `prepared` holds a text that Agent Hub or a panel wrote, and the new chat then says to press the arrow.
- News (`news` ahead of `seen`) makes a chat unread. A page that shows the chat, with a sign of the person in the last 3 minutes (`src/web/app/somebody-there.ts`), calls `POST /api/chats/:id/seen`; when no page does so within 4 seconds, a notification goes out.
- Attached files go to `attachments/` in the agent's folder (`POST /api/agents/:id/attachments?name=`, the bytes as the body). The files that a turn made come from comparing the folder before and after it.
- The chats of a removed agent stay on disk and come back when the same folder is added again.
- The screens (`src/web/features/chats/`) only add to the agent page: the chat tab, the list at the side, the badges and `afterCreate`. `data.ts` holds the hooks, `view.ts` what a turn shows, `synced.ts` how an answer and the events after it join, `outbox.ts` the messages that wait for the computer, `drafts.ts` what is not sent yet: the text, the files and the picked skill. Any part of the page may add to a draft with `drafts().add`, and nothing goes out before the person sends it. A text in the main box answers the question that waits, when there is only one (`answeredBy` in `view.ts`). `use-rest.ts` keeps the conversation at its end, or at the top of the card that waits. To open a new chat with a prepared text, call `prepareChat(agentId, text)` and go to the address that it gives.
- Below 900 pixels a conversation covers the whole screen, and the chat tab shows the list. Above, the list stays at the side.
- In the demo, a message with "approval", "question", "tool", "login", "limit", "credit" or "fail" shows that state.

## Backups

- The `backups` feature (`src/server/features/backups/`, `src/shared/backups.ts`) keeps a copy of every agent whose `backup` is on in each place that the person picked. In a folder: `Agent Hub Backup/<agent>/` is the live copy, `history/<agent>/<day>.zip` the daily copies, and `.agent-hub/<agent>.json` a record with the agent's id, name, colour, icon and engine. The record has no trust level, so a restore never brings full trust back.
- `mirror.ts` makes one folder equal to another. Every file goes whole to a working folder on the same disk and then takes its place by a rename. It removes files last, and only after it looked again that they are gone from the agent (`isGone`). A file that another program holds keeps its earlier copy (`skipped`), and comes later. A link to a disk that is away keeps what it held (`away`).
- **What protects an agent** (`protection.ts`, pure rules with Windows and Linux paths; `src/shared/protection.ts` holds the words): `roleOf` says what a place takes of an agent ("whole", "chats" or "none"), and `protectionOf` says what keeps the agent safe ("online", "copied", "own-copy", "same-disk" or "none"). `guard.ts` keeps the answers for the manager. A question to the computer that fails keeps its last answer, and never stops a copy. An agent with a link that leads out of its cloud folder (`links.ts`) gets a full copy like any other, because a cloud program does not follow the link.
- `surroundings.ts` asks the computer: the folders that Google Drive, OneDrive and Dropbox keep online (`src/server/platform/cloud-folders.ts`), and the disk behind a path (`mounts.ts`, `windows-facts.ts`). Settings stay behind after a program is gone, so a program counts only while it runs, and for a week after (`backups.clouds`). On any doubt about a disk, two drives count as one: never let a copy look safer than it is. With the fake engine it is the demo's computer: `Google Drive` and `OneDrive` are online, and `Backup disk` is another disk.
- **On a Mac** (`src/server/platform/mac-facts.ts`): an APFS volume counts as the disk of its store, and a disk image, a volume on several disks and any doubt count as no other disk. All network folders count as one, because one server has several names. iCloud Drive needs no running program: the account of the person says whether it is on. Documents and Desktop count as online only with the mark of macOS on that folder, and a `.nosync` folder never. Only the names in `~/Library/CloudStorage` are read, because macOS asks the person before a program looks inside. `withNamesOf` (`scan.ts`) brings together the two ways to write an accent, and `isGone` knows the file that iCloud leaves in the place of one that is only online.
- An agent in a cloud folder gets no second copy in the same cloud: a place there takes only its chats, in `.agent-hub/lives-here/<agent id>/` (`residents.ts`), apart from any full copy that an earlier version made. Its live copy and its days go to `state/daily`, the place with the id `computer`. The place stays in sight while it holds copies, also when the cloud folder is gone. They stay on this computer so that a cloud folder that empties itself does not take them along, they use no room in the cloud, and a file that the program keeps online only comes down once and not each day. A copy that a cloud program makes after a conflict is a file of the person: copy it like any other.
- `GET /api/backups/about?path=` tells what a folder means for an agent in it, before the person adds it. The agents screens show it through `agent.FolderNote` and `agent.BackupNote` of the `WebFeature`.
- **Where the agents live** (`home.ts`): the person picks a folder (`POST /api/backups/home`), new agents go there (`setHome` of the agents), and a cloud folder also becomes a place. `GET /api/backups/choices` gives the cloud folders, and `GET /api/backups/look?path=` what a folder is: its program, whether only the person can tell (`ask`), whether it is on the main disk, the agents that live there and the copies in its backup. `POST /api/backups/use` adds agents that another computer left there, and `arrivals.ts` brings the chats from `lives-here` to every agent that is new here, however it was added, for a week and each chat once. A chat that the person deleted is named in the record, so no later computer brings it back. A restore and an arrival take turns (`turns.ts`). `POST /api/backups/not-online` takes back a "yes" at once, and `onlyCopies` on `POST /api/backups/places` sends a home on that disk back to the usual folder. Never move an existing agent.
- What the person says about a program is kept as `online` in the `backups` store, and counts as the program "other".
- Agents may live in a backup place, but never inside `Agent Hub Backup/` (`inBackupFolder`): the agents API refuses such a folder. No backup goes into another one.
- `junk.ts` lists what stays out: `node_modules`, `__pycache__`, the parts of a Python environment, `.git`, and the small files of Windows, macOS and Office. `.git` stays out because a copy taken while git works can be broken, its many small files are slow in a synced folder, and its settings can hold a password. Never add something that can be a person's own file.
- Never delete a copy because something is gone: a missing or empty agent folder, a removed agent and a removed place keep their copies. A place that lost its copies (`changed`) waits for the person, because it may be another disk with the same letter. An error while reading a place is never "no copy here".
- Each copy holds the agent's chats in `.agent-hub-chats/` beside its files (`chats.ts`): `withChats` adds them to the scan of the folder (`Scan.elsewhere` says where such a file really is), so the live copy, the days and GitHub all get them. Read a file of a scan with `sourceOf`, and ask `isGoneFrom` before a copy goes: a chat leaves a backup only when the person deleted it, never because its file is missing. The agent's own folder never gets that folder: a restore takes the chats out of what arrived (`holdChats`), and shows them once the files are in place. A restore never changes or removes a chat that the agent has now.
- `worker.ts` works through the agents of one place, and each place has its own worker. `destination.ts` is the port: something new that keeps copies is a new `Destination`. Throw `PlaceFailure` when the whole place waits, `AgentFailure` when only this agent does.
- `watch.ts` hears changes; every 10 minutes `manager.ts` compares every agent, for the changes that the system did not tell. Only the agent's folder is read when nothing changed.
- The page tells one thing first: the state card, then the places, what is copied, and two lines for the restore and for where the agents live. With no place yet, only the state card with its button and these two lines show. The card says when the last copy was (`lastShown`), and a line below says it only when it differs.
- **Never call something safe that is not.** `headline` (`src/web/features/backups/state.ts`) gives the title of the state: an agent whose switch is off and that nothing else protects turns "All your agents are safe" into "All but Invoices are safe". `troubleOf` picks the one thing that needs the person, and the state card says it with its buttons.
- A daily copy is the first one of its day, so today's may hold what a later change lost. `sameAsNewest` names the day that holds the same as the live copy, and the restore leaves that day out.
- The answers of a restore live in the browser's history (`restore-history.ts`), so Back goes one step.
- `GET /api/backups` gives the `BackupsView`; `backups.changed` sends each new one. A place that is away is calm (`offline`) for a week, then a `problem`.
- Restore (`restore.ts`): the copy arrives whole in a hidden folder beside its place, then becomes a new agent, or takes the place of what an agent holds after a safety copy (`<folder> (before <day>)`, in the language of the page: `safetyName`). All copies pause meanwhile, and the restore marks itself as working. It is all or nothing: a file that cannot be replaced brings the safety copy back, and `backups.replacing` remembers a restore that a power cut broke off (`recover`). An agent that stays half restored is left out of the copies, so its good copy stays. `sources.ts` is the port to read copies from. A restore of the live copy on a new computer goes on in the same copy. `GET`, `POST` and `DELETE /api/backups/restore`, and `backups.restore` for the progress.
- The web feature (`src/web/features/backups/`) exports `BackupsRow` (its line in the settings), `BackupsPlaces` (the places alone, for a page with its own way to add them), `SafePlace` (the questions about a safe place, for the setup and `/settings/backups/home`), `useGitHubSetup` (null while there is no way to sign in) and `RestoreAgent` (the whole restore). Its page is `/settings/backups`, with `/settings/backups/restore`. `safe-flow.ts` decides which question comes. `PlaceMark` draws the logo of a service; `logos/README.md` holds their sources and rules. OneDrive has none, because Microsoft allows no use of its icon.
- GitHub (`github/`): one private repository, `agent-hub-backup`, with the same layout as a backup folder. It uses GitHub's HTTP API and no git program (`api.ts`), and saves commits (`copy.ts`); the commits are the daily copies. The login is the device flow, from Eva (`login.ts`). `config.ts` holds the client id of Agent Hub's OAuth app: `AGENTHUB_GITHUB_CLIENT_ID` replaces it, and a value that starts with `PUT-` turns GitHub off. The token goes to the system's password store (`Bun.secrets`), or to a file in `state/` that only the user reads. A Mac always gets the file: its Keychain can ask for a password after each update of a program with no developer account. Nothing goes up when the repository is public. Files that hold passwords (`isSecret`) and files over 50 MB stay out. A restore over an agent keeps those that it has (`staysHere`). GitHub takes about 80 saves a minute and 500 an hour: `copy.ts` saves in parts, whose commits end with `partMark`, and a restore never offers a part as a day.
- An agent whose folder is a git repository with a remote keeps its own copy (`own-remote.ts`): GitHub skips it (`ownCopy`), and the backup folders still copy its files. Never write into its `.git`.
- `AGENTHUB_GITHUB=fake` picks a GitHub in memory (`github/fake.ts`) for the tests and the demo. `POST /api/backups/github/fake` with `login` answers its sign-in.
- In the demo, `POST /api/backups/demo` with a `scene` (`src/server/features/backups/scenes.ts`) shows a state that is hard to bring about: `empty`, `copying`, `offline`, `full`, and `real` to end it.
- Build a path of a copy with `fullPath` (`scan.ts`), which gives Windows the long form.

## Folders

- The page cannot open the computer's file dialog, so the `folders` feature browses folders on the server: `GET /api/folders?path=` (home when empty) and `POST /api/folders` to make one. Any feature that needs the person to pick a folder uses it. The demo starts it in `Computer` inside the temporary home.
- On a Mac (`features/folders/mac.ts`) the picker offers iCloud Drive, the other cloud folders and the disks in `/Volumes`, and hides `~/Library`. After the person refuses a folder, each try fails with `EPERM`: `isRefusedByMac` turns that into the reason `not-allowed`, whose text says where to allow it.
- `<FolderPicker existing />` is for a folder that must be there already: it offers no new one. At the start of the way, "The folder above" leads higher (`folderAbove`), because Linux has its other disks there. The way to the open folder is one line, and each part goes there (`waySteps`).
- Never show a raw path to a person. `<FolderWay path />` (`src/web/app/folders/FolderWay.tsx`) says it from the nearest known folder ("Documents › Agents › Class helper"), in the person's language, and shows the whole path on a tap. `useFolderWay()` gives the same words for a sentence or a button.

## Desktop

- `src/server/platform/` holds the code that runs Agent Hub as a program: the exit codes (`exit-codes.ts`, a contract with the supervisor and the systemd unit), the instance lock, the stored port (`port.ts`), the start problem file, and the activity registry.
- One server runs per data home. `agenthub run` takes `state/instance.lock`, which a crash never leaves blocking.
- The port: `AGENTHUB_PORT`, else `state/port.json`, else 7460. It never changes by itself. On a taken port, `run` writes `state/start-problem.json` and exits with code 5; `agenthub status` and the tray read it, and `agenthub port next` picks another port.
- `agenthub supervise` runs `agenthub run` as a child (`platform/supervisor.ts`, from Eva): it starts it again after a crash (5 s, then up to 30 s), at once on code 4. It ends on 0 and 3, and parks on 2 and 5 until a restart request. One supervisor runs per home (`state/supervisor.lock`); the command line reaches it through one file per request in `state/supervisor/` ("stop" or "restart"), since Windows has no signal for that; `agenthub start` wakes it only when it is parked. Its output and the server's go to `logs/agenthub.log`.
- `agenthub start`, `stop`, `restart` and `open` share `src/server/cli/lifecycle.ts`. `start` runs the supervisor hidden: on Windows through `Start-Process` and `conhost --headless` (`platform/background.ts`), never as a direct child, which would give conhost an input and stop it.
- `agenthub service install` (`platform/autostart.ts` and `autostart-control.ts`, from Eva) starts Agent Hub at sign-in with no administrator: on Windows a `HKCU\...\Run` value named `AgentHub` that runs `conhost --headless agenthub supervise`; on Linux the systemd user unit `agenthub.service`. It also stores the port at install: 7460, or the next free one.
- On Windows, `agenthub supervise` shows a tray icon (`platform/tray/`, from Eva): `view.ts` decides the colour, badge, tooltip (63 characters at most) and menu in three languages; `tray.ps1` only draws it, reads each view from a file (Windows PowerShell never reads the input pipe of Bun), and hides its icon at the end. Menu: Open Agent Hub (also a click), Use another port (when it is taken), Restart, Quit. `AGENTHUB_TRAY=0` turns it off.
- **The entry in the Start menu** (`platform/menu-entry.ts`): `Agent Hub.lnk` in the person's own Start menu, or `agenthub.desktop` in their apps on Linux. It runs `agenthub launch`, on Windows through `conhost --headless`, so no console shows. Agent Hub makes it by itself, in `run` after a good start and in `service install`, because an installed copy updates itself and never runs the install script again. `state/menu-entry.json` remembers where it went: with that mark and no entry, the person deleted it, and it never comes back. `service remove` takes both away. Only an installed release with the usual data home makes one: never a demo, a test, the source or a home from `AGENTHUB_HOME`.
- **The installed apps of Windows** (`platform/windows-app-list.ts`): each start and `service install` write the entry in `HKCU\...\Uninstall\AgentHub`, with the present version, and put a copy of `install/uninstall.ps1` beside the program for its Uninstall button. Only an installed release at its usual place does so. The script takes the entry and its own copy away last, so a person can press Uninstall again after a part that could not go. From a file, it waits for Enter at the end, because the window closes with it.
- **On a Mac** (`platform/launchd.ts`), the start at sign-in is a LaunchAgent, `~/Library/LaunchAgents/com.triunitystudios.agenthub.plist`. launchd starts the supervisor again after every exit code but 0, so `launchdExitCode` turns the codes that a start cannot fix into 0. After a crash of the supervisor alone, its server stays behind, and the new supervisor stops it first (`cli/orphan.ts`). other projects report that launchd can refuse a program that took the place of the one it loaded, so after an update the old supervisor ends and `start` of the new program takes over (`cli/hand-over.ts`). `start` makes launchd read the entry again (`bootout`, then `bootstrap`), and starts the supervisor itself when launchd does not answer, such as over SSH. `turnOff` only removes the file. A LaunchAgent gets a short `PATH`, so the file holds that of the Terminal and the folders of the usual installers.
- **The menu bar of a Mac** (`platform/tray/menu-bar.jxa`): `osascript`, which comes with macOS, draws the same views as `tray.ps1`, and ends with the supervisor. A click opens the menu there, so the state in words is its first line and no text asks for a click (`menuFirst`).
- **The app of a Mac** (`platform/menu-entry-mac.ts`): `~/Applications/Agent Hub.app` holds a script that runs `agenthub launch` in the background and ends at once. macOS only shows an app that still runs, and would not run it again at the next click. The mark and the rules are those of the entry in the Start menu.
- `agenthub launch` (`cli/launch.ts`) has no window to speak in. It opens Agent Hub, and when the start takes more than 6 seconds or fails, a page of its own (`cli/launch-page.ts`, no script, a random address on `127.0.0.1`) that says why, holds the button that fixes it, and goes on to Agent Hub in the same tab. `state/launch.json` keeps two clicks from opening two tabs. `service remove` takes that file away, which ends a page that is still open: Windows removes no program that runs. Its steps go to `logs/agenthub.log`.
- `start`, `open`, `launch`, `restart` and `stop` count an Agent Hub on the port as their own only when that server holds the lock of this home (`isOurs` in `cli/lifecycle.ts`): two people on one computer can have the same port.
- Mark busy work with `services.activity.mark("working")`, and a question for the person with `mark("needs_you")`; call the undo when it ends. The tray shows it, and an update waits for `activity.isIdle()`.
- The command line and the tray speak the language of the system (`src/server/platform/texts.ts`, `AGENTHUB_LANG` first). Put the texts of a command in `src/server/cli/messages/<name>.ts`.

## Remote access

- The `remote` feature (`src/server/features/remote/`, `src/web/features/remote/`) is the door from outside. Other devices reach the app only through Tailscale (`tailscale serve`, never Funnel); the server still listens on `127.0.0.1`.
- A request is local when its Host is a loopback name and it carries no proxy header (`X-Forwarded-*`, `Forwarded`, `Tailscale-User-Login`). A local request needs no login. Any other request needs the cookie of a paired device, or it reaches only the routes that pair it. A forged header only makes a request look remote.
- Use only the HTTP mode of `tailscale serve` (`serve --bg --https=<port> http://127.0.0.1:<port>`). It adds the proxy headers. Raw TCP forwarding (`--tcp`, `--tls-terminated-tcp`) adds none, so every tailnet device would look local.
- On a Mac the program is inside the Tailscale app, from the App Store or from the website, and `TAILSCALE_BE_CLI=1` keeps the app from opening its window.
- Pairing: the new device shows a 4-letter code, and the person types that code on a trusted page; the prompt never shows the code, so a request from someone else cannot pass for theirs. `CodeField` is one field drawn as four boxes: the marked box is the letter that the next key replaces. Each source holds one waiting request. The device then collects an HttpOnly cookie (`__Host-` over HTTPS). Only SHA-256 hashes of tokens are stored (`remote.devices`). Removing a device closes its event socket, and its page shows pairing again.
- The base offers `services.checkAccess(check)` for this: every `/api` request and the socket pass it after the Host/Origin guard. On the page, a feature's `Gate` wraps the app (the pairing screen) and its `Overlay` shows on every page (the approval prompt). `onApiRefusal` (`src/web/app/api.ts`) hears every 401 and 403.
- `RemoteWatcher` (`watcher.ts`) reads Tailscale every 30 seconds and on demand, runs `tailscale serve` on the app's own port (`https://<name>.ts.net:7460`, so it never takes 443 from another program), and allows that host through `services.allowHost`. Its step (install, start, sign in, HTTPS, ready, failed) drives the guided setup at `/connect`. A press on "I did it" always gets an answer: `look` of `useRemoteStatus` says that Agent Hub looks, or that the step is still not done. A refused permission has a `hint`: "operator" on Linux, with the line for the Terminal, and "account" elsewhere. Keep the real Tailscale code thin (`tailscale.ts`); `AGENTHUB_TAILSCALE=fake` picks the scripted fake, which the demo uses and `POST /api/remote/fake` moves on.
- The web feature exports `RemoteSetup` and `useRemoteStatus` for the setup, and `DevicesRow` and `NotificationsRow`, its lines in the settings.
- Notifications: call `notify(services, message)` from `src/server/features/remote/index.ts` with `url` (a page of the app) and `texts` in the three languages; each device reads its own language. A device that has the page of `url` on its screen, with the person there, gets none (`useInView`). Each push is empty and signed with a VAPID key kept in the `remote.push` store; it wakes the service worker, which reads the newest notice of its device. Pushes go only to the browsers' push services.
- The service worker is served from `/api/remote/sw.js` with `Service-Worker-Allowed: /`, behind the device check. It keeps the app's own files for a page that opens offline, and never an `/api` answer. The web feature also exports `NotificationsSwitch`.
- In the demo, a request with `X-Forwarded-For` acts as a phone through Tailscale.

- The setting "Start with the computer" uses the same `autostartControl` as `agenthub service`. On Linux it only disables the unit and keeps its file, because a running Agent Hub needs it to start again after an update.
- The setting "Keep this computer awake" (`desktop.settings` store, `platform/keep-awake.ts`) starts a helper that ends with Agent Hub: a hidden PowerShell with `SetThreadExecutionState` on Windows, `systemd-inhibit` on Linux, `caffeinate` on a Mac. The web piece is `src/web/features/desktop/`, at `/settings/computer`.

- Updates (`features/updates/`, `platform/self-update.ts`, from Eva): every 6 hours, an hour after a failure, the server reads `SHA256SUMS` of the latest release, checks its Ed25519 signature with `release-key.ts`, downloads the asset of this computer, checks its checksum, runs the new file once (`version`), renames the old file aside (`.old`) and puts the new one in place. It installs and restarts only when `activity.isIdle()`, then exits with code 4; a supervisor whose own program changed starts a new supervisor. Automatic for every release, unless the person turns it off. `agenthub update` does the same by hand. "Check for updates" on the page (`POST /api/updates/check`) always looks, and installs only with automatic updates on; else the page offers the version (`available`). `AGENTHUB_RELEASE_DIR` points at a local release folder for tests; only then does `AGENTHUB_RELEASE_PUBLIC_KEY` replace the key.

- Install: `install/install.ps1` (Windows, `irm ... | iex`) and `install/install.sh` (Linux and macOS, `curl ... | sh`) are release assets. No administrator rights. They download the binary, check it against `SHA256SUMS`, put it in `%LOCALAPPDATA%\Programs\AgentHub` or `~/.local/bin`, run `agenthub service install` (port, start at sign-in, start) and `agenthub open`. The script owns the screen: it keeps what these commands print out of the picture and reads the exit code (`exit-codes.ts`) and the address. In a window it draws steps, a true progress bar and calm problems; with a pipe or `NO_COLOR` it prints plain lines. Sentences keep the window's own colour, and the characters are those that every font of a Windows console has. A new text goes in both scripts in the three languages, and a new problem also in `docs/install/*.md`; `test/unit/install/` compares them, the pictures and the website, and runs the scripts against a release that breaks off, is damaged or is away. `uninstall.*` asks before it removes the data. Keep the PowerShell scripts pure ASCII (accents as `\u` escapes): Windows PowerShell 5.1 may read a downloaded script in another encoding. The `sh` of a Mac is bash 3.2: write `${name}` before a character that is not ASCII. The CI jobs `install-windows`, `install-linux` and `install-macos` run `scripts/smoke-install.ts`, which also opens Agent Hub from its entry (`scripts/lib/smoke-entry.ts`) and watches that no console window shows on Windows.

## Demo, browser tests and captures

- `bun run demo` starts the app with the fake engine, in a new temporary home (`test/e2e/serve-demo.ts`). It drops every inherited `AGENTHUB_*` variable but `AGENTHUB_DEMO_*`. `AGENTHUB_DEMO_HOME` must not exist yet, or be a folder the demo made. Port 7461, or `AGENTHUB_DEMO_PORT`.
- A server feature writes its example data in its optional `demo(services)` hook, which runs only for the demo, before `start`.
- `bun run e2e` runs the Playwright specs against the demo. Wait for what the page shows (`await expect(locator).toBeVisible()`), never for a time. In a cloud session Chromium is pre-installed: never run `playwright install`.
- `bun run capture` writes `captures/<screen>-<phone|laptop|desktop>-<light|dark>.png` for every screen in `test/e2e/screens/*.ts`. Options: `--only <screen>` (repeatable), `--lang en|es|ca`, `--size phone|laptop|desktop` (a laptop is 1366x640), `--theme light|dark`, `--width <pixels>` for a wide window, `--out <folder>`. The `languages` job of CI takes every screen in Spanish and in Catalan, so a `prepare` never names a text of the app: it uses a class, or `wordsOf(page, messages)` (`test/e2e/words.ts`), which gives the texts in the language of the page. The example data of the demo stays in English. Add the screens of your area in its own file there; its `prepare` waits for what the data shows, and its `after` undoes what `prepare` left in the demo.
- `bun run readme-image` makes the pictures of `README.md` in `docs/images/` from those captures (`scripts/lib/readme-pages.ts` picks the screens). Run it again when one of those screens changes.

## Web

- The style is Cercano (`docs/design/cercano-reference.html`). Use only the tokens of `src/web/app/styles/tokens.css`, so light and dark both work. `theme.ts` sets `data-theme` on `<html>`.
- **Two scales, both in `tokens.css`.** Compact on a computer with a mouse (from 900 pixels), large to touch (a phone, a tablet) and in the first-run setup (`.shell--focus` sets the large sizes again). Take every height, gap, corner and text size from a token, and never write one for a single screen: use `--control-height` for a button, `--target` for anything else to press, `--row-height` for a row, `--page-pad` and `--card-pad` around things. The text of a chat (`--text-read`) stays 16 pixels. Write a text size in rem, never px, so the larger text of a browser works. Let a part fill the window with flex or grid, never with a sum of the other heights. `useScale()` (`src/web/app/scale.ts`) tells the scale to code, such as an agent's panel.
- **One look for every press.** Each `<button>` gets a light veil under the mouse and a stronger one while pressed (`base.css`, `--veil`). Give a link or a label that acts as a row or a tile the class `press`. Write no hover, press or movement of your own.
- **Never a wait with no words.** A part of a page that is not there yet is `<Loading what="agents" />`; its words are in `src/web/app/ui/loading-messages.ts`. A bare `Spinner` always stands beside words that say what goes on.
- **A button shows its own work.** When `onClick` gives a promise, `Button` shows a spinner inside after a moment and takes no second press. So give the promise back all the way up (`Press`), and never `void` it there. `busy` is only for work that starts elsewhere, such as in a form. The `reload` of a data hook is a `Press`: give it to the button as it is.
- **The width of a button.** A button is as wide as its words, at the left; on a phone the main one fills the width. A direct child of `stack`, `page` or a card gets this by itself. Put a group of buttons in `actions`, the main one first. A label fits on one line at 360 pixels in the three languages: shorten it when it does not.
- Build screens from the kit (`src/web/app/ui/index.ts`) and the page classes (`page`, `page__title`, `stack` in `base.css`). Use `Icon` for every icon; never emoji. The title of a page and its way back stand on one line (`page__top`), and the main buttons of a form stay in sight (`page__actions`).
- **One rule for the colour:** inside the page of an agent (`.agent-page`), the colour of the agent takes the place of the accent, by `agentAccent` (`AgentPage.tsx`). Every kit part there takes it by itself, so use `--accent` and never name a colour. Everywhere else the accent is the app's.
- Theme and language follow the device; the person's override stays in the browser (`preferences.tsx`).
- Design for a phone first: the shell has a bottom tab bar below 900 pixels and a side bar above that stays in sight. A menu entry stays marked on every address below its own, such as `/settings/backups`. A page with its own header line says so with `ownHeader` of its `WebFeature`: a phone then leaves the logo out, as on an agent page.

### Add a web feature

1. Create `src/web/features/<name>/index.tsx` that exports `feature: WebFeature` with `id: "<name>"`, a `path` and a `Page`. Add `nav` (label, icon, order) to show it in the menu.
2. Add one line to `src/web/features/index.ts`, sorted by name.
3. To offer a way back to the page before, such as from a file to its chat, open the address with `from` (`<Link from>` or `navigate(to, { from })`) and read it with `useRouter().from`. It stays with the address across a reload.
4. Call the server with `api` or `useApi` (`src/web/app/api.ts`), and listen to events with `useEvent` (`src/web/app/events.tsx`).

### Engine screens

`src/web/features/engines/index.tsx` exports the pieces to embed: `EnginePicker` (one row per AI), `EngineLogo`, `EngineSetup` (install, log in and check one engine; with `onReady`, for a wizard, it checks by itself, makes it the default and shows the way on), its parts `InstallPart`, `LoginPart` and `CheckPart`, and `useEngines` (the live list and the default). The page is `/settings/engines`, and each AI has its own address below it. The one that the agents use (`engineInUse`) looks chosen, and Pi waits behind "More options" unless they use it (`listed`). The specs and captures set a fake engine's state with `test/e2e/engines-demo.ts`; `installWaits` keeps an install at 50 percent.

The logos are in `src/web/features/engines/logos/`, with their sources and rules in its `README.md`. Use `EngineLogo` wherever the app names an AI as a choice or a state. Never change a shape or a colour, and never use them on the website or in a way that suggests a link with the vendor.

### The first-run setup

- `src/shared/setup.ts` holds the progress and `changeSetup`, the only place that says which part comes next. The safe place comes before the first agent, because it decides where new agents live. The server feature `setup` keeps it, so another device goes on with it (`GET` and `POST /api/setup`, `setup.changed`). An open page keeps its own place, so a step on another device never closes a form. Only the AI cannot be left for later. A copy that has an agent and a default AI counts as finished.
- The web feature (`src/web/features/setup/`) shows it at `/setup`. Its overlay opens it on a visit that starts at `/`, until it is finished. A `WebFeature` with `focus: true` shows its page with no menu.
- `welcomed` is false only at the start of a new setup, so the first words show once. Every change sets it.
- **One screen, one question.** Each screen has one title, at most one short line, one main button, and quiet ways besides it. Help and the way out are at the foot of the page. Put nothing beside the step.
- The page gives a `StepsHost` to the pieces inside it (`src/web/app/ui/Steps.tsx`). Under it, `Steps` tells its place ("Part 1 of 5 · Step 2 of 3") instead of drawing it, `StepTitle` is the large `h1` of the screen and takes the focus of a button that went away, `StepCard` has no card, and `Meanwhile` shows the examples after 3 seconds of a wait. In settings the same pieces are a card with a heading. So a piece needs one `StepTitle` in each of its states, and one `Meanwhile` in each long wait: it shows below the buttons, in a place whose room is there from the start, so nothing moves.
- `ai-question.ts` decides the first question, `safe-step.ts` the screens of the safe place, `scenes.ts` the examples that play (`LiveScene.tsx`, with fixed sizes, so nothing moves).
- Each part embeds the pieces of another feature: `EnginePicker` and `EngineSetup`, `CreateAgent`, `AddFolder` and `RestoreAgent` (`onCreated`, `onAdded` and `onRestored` say what comes next), `RemoteSetup`, `SafePlace` and `ComputerSettings`. Change a step in its own feature, so settings and the setup stay the same.
- The demo has been set up. A spec or a capture starts it again with `startSetup`, past the welcome screen unless you ask for it, and ends it with `endSetup` (`test/e2e/setup-demo.ts`).

### Help

The help pages (`src/web/features/help/`) each answer one question. `src/web/app/help.tsx` holds the topics (their titles are in `help-messages.ts`), and `<HelpLink topic="phone" />` links to one from a screen where a person may be lost. Keep a page to a few lines in the words of the owner's tutorial: the brain, the folder, memory, skills, results.

### The settings

`/settings` is a short list, one line for each area: its icon or logo, its name, how it is in a few words, and an arrow (`Row` and `Rows` of the kit). The feature of the area gives its own line, such as `BackupsRow`, and its page holds the details. A line says only what is true now. The settings own two small pages, `/settings/look` and `/settings/notifications`.

### Report what is broken

- A feature reports its problems with the optional `useHealth` hook of its `WebFeature`. It returns a list of `HealthProblem` (`src/web/app/feature.ts`): what happened, what to do, the label of one button and the page that guides the fix. Return the same list while nothing changes.
- Say an error in plain words first: what happened, and the simplest thing to do. Put a command, or the program's own words, behind one line (`Disclosure` of the kit). A command that is the fix itself is a numbered step in sight, only on the system that it is for.
- When something did not load, say what to do with `useNoAnswer()` (`src/web/app/no-answer.ts`). On another device it says to check that the computer is on; on the computer itself, that Agent Hub does not answer.
- Report only what the person must fix. A part that they never set up, or a disk that is away for a day, is no problem.
- `useProblems()` (`src/web/app/health.tsx`) gives every problem. The settings entry of the navigation shows a red mark (`nav.useAlert`), and `/settings` lists each problem once, at the top. The line of the area only gets a small mark.
- Remote access is `broken` (`RemoteStatus`) only when it worked before and has been away for 5 minutes. The `remote.access` store remembers that it worked, and the port that Tailscale publishes: Tailscale keeps an address for good, so a change of the port and `service remove` take the last one away; `POST /api/remote/forget` clears it.
- `recheckEngines(services)` tells the pages about a login that ended. The chats call it after a turn whose login was refused. `/settings/engines/<name>` opens the steps of one AI (`enginePath`).

### Add to the agents screens

The agents feature (`src/web/features/agents/`) owns `/` and `/agents/...`. Another feature adds to it through the `agent` field of its own `WebFeature` (`src/web/app/feature.ts`), so its usual line in `features/index.ts` is the only registry line:

- `tabs`: a tab of the agent page, at `/agents/<id>/<tab id>`, sorted by `order` (the files tab has 30; the first tab opens with the agent). `shows(layout)` leaves the tab out for some agents. Its `Panel` gets the agent, the layout of its folder and the rest of the address.
- `side`: a list at the side of the agent page, such as the chats.
- A tab with `resume` goes back to where the person was in it, such as the chat that was open.
- `useBadges`: a hook that gives `{ unread, needsYou, working, lastActivityAt }` by agent id. Return the same object while nothing changes, and null while you do not know yet: a tile then says nothing instead of "No chats yet". The tiles and the navigation show the sum of all features.
- `FolderNote` and `BackupNote`: what a feature says about a folder before an agent lives in it, and about the backup of one agent in its settings.
- `afterCreate(agent, purpose)`: the address to open after the person made an agent, such as a chat with a prepared prompt that finishes it.

Each change in the settings of an agent saves by itself, and `SaveNote` says so beside it: no button, and no message over the page.

`useAgents`, `useAgentDetail` and `agentPath` come from the feature's `index.tsx`. The folder picker (`src/web/app/folders/`) is for any feature that asks the person for a folder. `Markdown` in the kit shows Markdown safely, with links and pictures of the agent's folder through `resolveLink` and `resolveImage`.

### A form in steps

A form with several steps on one address uses `useStepHistory` (`src/web/app/use-step-history.ts`): the Back of the browser and of the phone then goes one step back. The hook holds what the person wrote, so a reload or a visit to a help page keeps it. End it with `finish`, which takes its steps out of the history. Show one way back on a page: the page's own link at the first step, the form's button after it.

### Add a text

Every text that a person reads, also `aria-label`, `title`, `placeholder` and `alt`, lives in the `messages.ts` of its area: `defineMessages({ en, es, ca })`. Show it with `const t = useT(messages)` and `t("key", { name })`. TypeScript and `test/repo/messages.test.ts` fail on a missing key or a different placeholder. `bun run texts` fails on a text written in a component.

### Add a kit component

Put it in `src/web/app/ui/<Name>.tsx`, its styles in `src/web/app/ui/styles/<name>.css` (imported from `styles/index.css`), its texts in `ui/messages.ts`, export it from `ui/index.ts`, and show it on the `/kit` page.

## Release

- Every push to `main` whose checks passed runs `.github/workflows/release.yml`. It picks the version from the commit titles since the last `v*` tag (`scripts/lib/release-version.ts`): `feat` minor, `!` or `BREAKING CHANGE:` major, `fix`, `perf`, `refactor`, `build` patch, a revert patch when what it reverts released something; other types release nothing. A `version` in `package.json` above the picked one wins: raise it by hand to jump ahead, as from 0.8 to 1.0.0. Never push a `v*` tag by hand.
- It builds `agenthub-linux-x64`, `agenthub-linux-arm64` (on an arm runner) and `agenthub-windows-x64.exe` (on Windows, for the icon), smoke-tests each (`scripts/smoke-binary.ts`), writes `SHA256SUMS` with a `# version` line, signs it (`SHA256SUMS.sig`, Ed25519), and publishes a draft that it then marks as the latest release. `scripts/release-guard.ts` stops a stale run from publishing an older build. Run the workflow by hand (Actions, Release) to retry on the tip of `main`.
- `bun run build` on a Mac signs the program with no account (`signArgs` in `scripts/lib/build-args.ts`), because an Apple chip runs only signed code, the compile leaves an Intel program with a broken signature, and the one of an Apple program is the hash of that build. This one names Agent Hub, so that macOS can keep the permissions of the person after an update. Only a Mac can sign, so build a Mac program on a Mac. In the release, one Intel Mac builds and signs both Mac programs, because Apple chip runners are often not free. That build is a workflow of its own (`build-macos.yml`): a job can wait a day for a runner, so the release starts it and waits 6 minutes for a Mac and 20 for the whole build (`scripts/build-on-mac.ts`). It never stops a release: with a problem there, it goes out with no Mac file and a warning, never with one of the two (`scripts/lib/release-assets.ts`). For a Mac, such a release is no update and no error (`isUpdate`, `newestFor`). After each release, `installed.yml` installs it on both kinds of Mac with the line that a person pastes.
- Keep the asset names, `SHA256SUMS` and the key stable (`src/server/platform/release-files.ts`, `release-key.ts`): installed copies update from them. Changing one is a breaking change.
- The signing key is the secret `AGENTHUB_RELEASE_SIGNING_KEY`; its public half is in `src/server/platform/release-key.ts`. Without both, the release builds and checks the binaries, then stops with a notice and stays green. `bun scripts/new-release-key.ts` prints a new pair and the owner's steps.

## Website

- `site/` is the public page, <https://triunitystudios.com/AgentHub/>, for people who arrive from a link. `site/config.ts` holds the address, the links and the install lines. The first address picks the language of the browser; the pages are at `en/`, `es/` and `ca/`, and a visit stores nothing.
- React only draws the page when the site is built (`site/page/`). The browser gets plain HTML and one small script of ours (`site/client/`), which only adds: with no script and with reduced motion the page is whole and still. Move only `transform` and `opacity`, and put it in `styles/motion.css`.
- The texts are in `site/texts/<language>/`, with the same keys in each (`site/texts/index.ts`). The page is a promise in public: check each fact in the app before you write it, never invent a user, a number or a review, and change the page when the app changes what it says there.
- The page, `README.md` and the guides say "Mac, in testing" until the owner decides that it goes away, and never "coming soon". Where a text names a key, a Mac has its own text with Command (Comando, Ordre), not Ctrl. The link to the guide leads a Mac to its own part, whose name comes from the title there (`macPart` in `site/config.ts`).
- The styles use the tokens of the app; the build turns its dark block into a media query and leaves the compact scale out (`lib/theme-css.ts`). The pictures of the steps are those of `docs/install/pictures/`, with their words and colours replaced (`lib/pictures.ts`): a changed word there fails the build until the list there changes too.
- Every link inside is relative, because the site lives under a path. The content policy of each page forbids any request to another site: no fonts, statistics or pictures from outside.
- The build asks GitHub for the latest release. Any failure, also no release, stops the build, so the page that is live stays.
- `.github/workflows/site.yml` publishes it when the site changes on `main` and after each Release run. It is not in `check`. With GitHub Pages off, it ends with a notice.
- `bun run site` builds it into `dist/site` (`--release 1.2.3` skips the question to GitHub). `bun run site:serve` serves it. `bun run site:share` makes the pictures for shared links again: run it when the first screen changes. `bun run site:links` asks the outside links. Its specs are in `test/e2e/site.e2e.ts` and `test/unit/site/`.
- Use `docs(site)`, `test(site)` or `ci(site)` in the commit titles: the site is not part of the program, so it releases nothing.

## Commands

- `bun install`: install, and set up the git hooks.
- `bun run check`: the gate. `bun run check:fast` skips dead code and the tests.
- `bun test`: the unit tests. `bun run format`: fix the formatting.
- `bun run texts`: find texts outside the catalogues. `bun run icons`: make the icon files from the SVG (needs Playwright's Chromium).
- `bun run demo`: the app with the fake engine and example data. `bun run e2e`: the browser specs. `bun run capture`: the screenshots.
- `bun run build`: compile the binary for this machine into `dist/` (`--target`, `--version`).
- `bun run start`: run the server from the source. `bun src/server/main.ts version` prints the version.
