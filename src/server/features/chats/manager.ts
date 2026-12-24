// The chats of every agent: one turn at a time per chat, and the messages that wait for it. Adapted and
// simplified from Eva (`guplem/eva`, `src/core/sessions/session-manager.ts`).
import type { Agent } from "../../../shared/agents.ts";
import { applyChange, isWaiting, summaryOf, type ChatChange } from "../../../shared/chat-changes.ts";
import type {
  AskAnswerBody,
  Chat,
  ChatList,
  ChatMessage,
  ChatSnapshot,
  ChatSummary,
  SendMessageBody,
} from "../../../shared/chats.ts";
import { turnLevel, type Level } from "../../../shared/levels.ts";
import { chatAtStart, holdChats, type ChatsTarget, type HeldChats } from "./archive.ts";
import type { ChatDeps, NewsKind } from "./deps.ts";
import { chatError } from "./errors.ts";
import { promptOf } from "./prompt.ts";
import { liveChat, type LiveChat } from "./live.ts";
import { newChat, newTurn, readPatiently } from "./recover.ts";
import { searchChats } from "./search.ts";
import { titleOf, wantsTitle } from "./title.ts";
import { failed, RunningTurn, type TurnResult } from "./turn.ts";

export class ChatManager {
  private readonly live = new Map<string, Promise<LiveChat | null>>();
  private readonly summaries = new Map<string, ChatSummary & { readonly folder: string }>();
  private agentsById = new Map<string, Agent>();
  private readonly work = new Set<Promise<void>>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private closed = false;
  // Every chat was read once, and what the last run left half done is repaired.
  readonly ready: Promise<void>;

  constructor(private readonly deps: ChatDeps) {
    this.ready = this.readAll();
    this.ready.catch(() => undefined);
  }

  // The state and the place in the event stream are read in one go, so a page misses no change and
  // applies none twice.
  async list(): Promise<ChatList> {
    await this.ready;
    const chats = [...this.summaries.values()]
      .filter((each) => this.agentsById.has(each.agentId))
      .map(({ folder: _folder, ...summary }) => summary)
      .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    return { chats, seq: this.deps.publish.seq() };
  }

  async get(id: string): Promise<ChatSnapshot> {
    const live = await this.mustOpen(id);
    return { chat: live.chat, seq: this.deps.publish.seq() };
  }

  // Takes a message. It starts a turn, or waits for the running one. The same id never runs twice.
  async send(id: string, body: SendMessageBody): Promise<void> {
    await this.ready;
    const live = await this.openFor(id, body.newChatFor);
    const known = [...live.chat.turns.flatMap((turn) => turn.messages), ...live.chat.queue];
    if (live.takenBack.has(body.id) || known.some((message) => message.id === body.id)) return;
    const at = this.at();
    const { newChatFor: _agent, ...said } = body;
    const message: ChatMessage = { ...said, at };
    const named = wantsTitle(live.chat.title, known[0]) ? { title: titleOf(message) } : {};
    this.emit(live, { t: "fields", fields: { ...named, lastActivityAt: at } });
    this.emit(live, { t: "queue", queue: [...live.chat.queue, message] });
    if (live.turn === null) this.start(live, live.chat.queue, null);
    await this.save(live);
  }

  async stop(id: string): Promise<void> {
    const live = await this.mustOpen(id);
    if (live.turn === null) return;
    // Also when the answer is complete already and only the look at the folder is left.
    live.held = new Set(live.chat.queue.map((message) => message.id));
    live.turn.stop("person");
  }

  // Takes a message that waits out of the chat, before the agent hears it.
  async takeBack(id: string, messageId: string): Promise<void> {
    const live = await this.mustOpen(id);
    const queue = live.chat.queue.filter((message) => message.id !== messageId);
    if (queue.length === live.chat.queue.length) throw chatError("not-now");
    live.takenBack.add(messageId);
    this.emit(live, { t: "queue", queue });
    await this.save(live);
  }

  // Starts a turn with the messages that wait.
  async sendWaiting(id: string): Promise<void> {
    const live = await this.mustOpen(id);
    if (live.turn !== null || live.chat.queue.length === 0) return;
    this.start(live, live.chat.queue, null);
    await this.save(live);
  }

  // The chats of an agent whose name or messages hold every word.
  async search(agentId: string, text: string): Promise<string[]> {
    await this.ready;
    const ids = [...this.summaries.values()].flatMap((each) => (each.agentId === agentId ? [each.id] : []));
    // A chat that is not open is only read, so a search does not keep them all in memory.
    const read = async (id: string): Promise<Chat | null> =>
      (await this.live.get(id))?.chat ?? this.deps.files.open(id).read();
    return searchChats(ids, text, read);
  }

  // Tries the last turn again, with the messages that wait.
  async retry(id: string, turnId: string, level?: Level): Promise<void> {
    const live = await this.mustOpen(id);
    const last = live.chat.turns.at(-1);
    if (live.turn !== null || last?.id !== turnId || last.state === "done") throw chatError("not-now");
    // The engine failed before it did anything, perhaps because it lost the conversation. A new
    // conversation, with what was said before, gets the chat out of that corner.
    if (last.failure?.kind === "engine" && last.blocks.length === 0)
      this.emit(live, { t: "fields", fields: { engineSessionId: null } });
    const again = [...last.messages, ...live.chat.queue];
    this.start(live, level === undefined ? again : again.map((each) => ({ ...each, level })), last.id);
    await this.save(live);
  }

  async answer(id: string, askId: string, reply: AskAnswerBody): Promise<void> {
    const live = await this.mustOpen(id);
    if (live.turn === null) throw chatError("already-answered");
    live.turn.answer(askId, reply);
    // Who answers has seen the chat.
    this.see(live, live.chat.news);
    await this.save(live);
  }

  async rename(id: string, title: string): Promise<void> {
    const live = await this.mustOpen(id);
    this.emit(live, { t: "fields", fields: { title } });
    await this.save(live);
  }

  async seen(id: string, news: number): Promise<void> {
    const live = await this.mustOpen(id);
    if (this.see(live, news)) await this.save(live);
  }

  async remove(id: string): Promise<void> {
    const live = await this.mustOpen(id);
    live.removed = true;
    if (live.saveTimer !== null) clearTimeout(live.saveTimer);
    live.turn?.stop("person");
    // First, so a backup never sees a chat that is missing and not deleted.
    await this.deps.deleted(id).catch(() => undefined);
    this.live.delete(id);
    this.summaries.delete(id);
    this.deps.publish.removed(id);
    // The read waits for the writes that are on their way, so none brings the file back.
    await live.file.read();
    await this.deps.files.remove(id);
  }

  // The list of agents changed. The chats of a removed agent stop and leave the list; they come
  // back when an agent with the same folder does.
  async agentsChanged(agents: readonly Agent[]): Promise<void> {
    await this.ready;
    const before = this.agentsById;
    this.agentsById = new Map(agents.map((agent) => [agent.id, agent]));
    for (const summary of [...this.summaries.values()]) {
      if (this.agentsById.has(summary.agentId)) continue;
      const heir = agents.find((agent) => this.deps.sameFolder(agent.folder, summary.folder));
      if (heir !== undefined) {
        const live = await this.open(summary.id);
        if (live === null) continue;
        this.emit(live, { t: "fields", fields: { agentId: heir.id } });
        await this.save(live);
      } else if (before.has(summary.agentId)) {
        (await this.open(summary.id))?.turn?.stop("person");
        this.deps.publish.removed(summary.id);
      }
    }
  }

  // Keeps chats of a backup, hidden until `show` (`archive.ts`).
  async hold(chats: readonly Chat[], target: ChatsTarget): Promise<HeldChats> {
    await this.ready;
    return holdChats(chats, target, {
      isThere: (id) => {
        const here = this.summaries.get(id);
        if (here === undefined) return false;
        if (this.agentsById.has(here.agentId)) return here.agentId === target.agentId;
        // The chats of an agent that the person removed come back by themselves with its folder.
        return this.deps.sameFolder(here.folder, target.folder);
      },
      taken: new Set([...(await this.deps.files.ids()), ...this.summaries.keys()]),
      files: this.deps.files,
      now: this.at(),
      newId: this.deps.newId,
      show: (chat, file, agent) => {
        // The news of a new agent may still be on its way here.
        if (!this.agentsById.has(agent.id)) this.agentsById.set(agent.id, agent);
        this.live.set(chat.id, Promise.resolve(liveChat(chat, file)));
        const summary = summaryOf(chat);
        this.summaries.set(chat.id, { ...summary, folder: chat.folder });
        this.deps.publish.listed(summary);
      },
    });
  }

  // Stops the running turns, which then show as interrupted, and waits until all is saved.
  async close(): Promise<void> {
    this.closed = true;
    await this.ready.catch(() => undefined);
    for (const timer of this.timers) clearTimeout(timer);
    for (const each of await Promise.all(this.live.values())) each?.turn?.stop("closing");
    await Promise.all(this.work);
    for (const each of await Promise.all(this.live.values()))
      if (each !== null && each.saveTimer !== null) await this.save(each);
  }

  private at(): string {
    return this.deps.now().toISOString();
  }

  private async readAll(): Promise<void> {
    this.agentsById = new Map((await this.deps.agents()).map((agent) => [agent.id, agent]));
    const agents = [...this.agentsById.values()];
    for (const id of await this.deps.files.ids()) {
      const file = this.deps.files.open(id);
      const chat = await readPatiently(file);
      if (chat === null) continue;
      const current = chatAtStart(chat, agents, this.deps.sameFolder, this.at(), this.deps.newId);
      if (current === null) {
        await this.deps.files.remove(id).catch(() => undefined);
        continue;
      }
      if (current !== chat) await file.write(current).catch(() => undefined);
      this.summaries.set(id, { ...summaryOf(current), folder: current.folder });
    }
  }

  // The chat in memory. Every change goes through one copy, so two devices never write over each other.
  private open(id: string): Promise<LiveChat | null> {
    let found = this.live.get(id);
    if (found === undefined) {
      found = this.summaries.has(id) ? this.load(id) : Promise.resolve(null);
      if (this.summaries.has(id)) this.live.set(id, found);
      // A read that failed may work later.
      found.catch(() => this.live.delete(id));
    }
    return found;
  }

  private async load(id: string): Promise<LiveChat | null> {
    const file = this.deps.files.open(id);
    const chat = await file.read();
    return chat === null ? null : liveChat(chat, file);
  }

  private async mustOpen(id: string): Promise<LiveChat> {
    await this.ready;
    const live = await this.open(id);
    if (live === null || live.removed) throw chatError("chat-not-found");
    return live;
  }

  private async openFor(id: string, newChatFor: string | null): Promise<LiveChat> {
    if (this.summaries.has(id) || newChatFor === null) return this.mustOpen(id);
    const agent = this.agentsById.get(newChatFor);
    if (agent === undefined) throw chatError("chat-not-found");
    const live = liveChat(newChat(id, agent, this.at()), this.deps.files.open(id));
    this.live.set(id, Promise.resolve(live));
    this.summaries.set(id, { ...summaryOf(live.chat), folder: agent.folder });
    return live;
  }

  private emit(live: LiveChat, change: ChatChange): void {
    live.chat = applyChange(live.chat, change);
    if (live.removed) return;
    this.deps.publish.change(live.chat.id, change);
    const summary = summaryOf(live.chat);
    const { folder, ...before } = this.summaries.get(live.chat.id) ?? { folder: live.chat.folder };
    if (JSON.stringify(before) !== JSON.stringify(summary) && summary.title !== "") {
      this.summaries.set(live.chat.id, { ...summary, folder });
      if (this.agentsById.has(summary.agentId)) this.deps.publish.listed(summary);
    }
    if (live.turn !== null && live.saveTimer === null && !this.closed)
      live.saveTimer = setTimeout(() => {
        void this.save(live).catch(() => undefined);
      }, this.deps.limits.saveMs);
  }

  private async save(live: LiveChat): Promise<void> {
    if (live.saveTimer !== null) clearTimeout(live.saveTimer);
    live.saveTimer = null;
    if (!live.removed) await live.file.write(live.chat);
  }

  private see(live: LiveChat, news: number): boolean {
    const seen = Math.min(news, live.chat.news);
    if (seen <= live.chat.seen) return false;
    this.emit(live, { t: "fields", fields: { seen } });
    return true;
  }

  private start(live: LiveChat, messages: readonly ChatMessage[], retryOf: string | null): void {
    if (this.closed || live.removed) return;
    const turn = newTurn(this.deps.newId(), messages, this.at(), retryOf);
    const running = new RunningTurn(
      turn.id,
      {
        emit: (change) => {
          this.emit(live, change);
        },
        approve: this.deps.approve,
        onSession: (engineSessionId) => {
          if (live.chat.engineSessionId !== engineSessionId)
            this.emit(live, { t: "fields", fields: { engineSessionId } });
        },
        onAsk: () => {
          this.news(live, "needs-you");
          return this.deps.mark("needs_you");
        },
        now: this.deps.now,
        newId: this.deps.newId,
      },
      this.deps.limits,
    );
    live.turn = running;
    live.held = null;
    this.emit(live, { t: "turn-started", turn });
    this.emit(live, { t: "queue", queue: [] });
    const working = this.deps.mark("working");
    const work = this.drive(live, running, messages)
      .catch((error: unknown) => failed("engine", error instanceof Error ? error.message : String(error)))
      .then(async (result) => {
        // The next turn starts first, so Agent Hub does not look idle between the two.
        this.finish(live, turn.id, result);
        working();
        await this.save(live).catch(() => undefined);
      })
      .finally(() => {
        this.work.delete(work);
      });
    this.work.add(work);
  }

  private async drive(
    live: LiveChat,
    running: RunningTurn,
    messages: readonly ChatMessage[],
  ): Promise<TurnResult> {
    const stopped = (): TurnResult => ({ ...running.resultOf(null), files: [] });
    const agent = this.agentsById.get(live.chat.agentId);
    if (agent === undefined) return failed("folder-missing");
    const there = await running.unlessStopped(this.deps.folderExists(agent.folder));
    if (there === "stopped") return stopped();
    if (!there) return failed("folder-missing");
    const engine = await running.unlessStopped(this.deps.engineFor(agent));
    if (engine === "stopped") return stopped();
    if (engine === null) return failed("no-engine");
    const engineSessionId = live.chat.engine === engine.name ? live.chat.engineSessionId : null;
    if (live.chat.engine !== engine.name)
      this.emit(live, { t: "fields", fields: { engine: engine.name, engineSessionId: null } });
    return running.run({
      agent,
      engine,
      history: engineSessionId === null ? { kind: "new" } : { kind: "continue", engineSessionId },
      prompt: promptOf(live.chat, messages, engineSessionId !== null),
      level: turnLevel(messages, engineSessionId === null ? [] : live.chat.turns.slice(0, -1)),
      environment: this.deps.environment,
    });
  }

  private finish(live: LiveChat, turnId: string, result: TurnResult): void {
    const at = this.at();
    live.turn?.end();
    live.turn = null;
    this.emit(live, { t: "turn-ended", turnId, ...result, at });
    this.emit(live, { t: "fields", fields: { lastActivityAt: at } });
    // The person stopped it, so that is no news.
    if (result.state !== "stopped") this.news(live, result.state === "done" ? "finished" : "failed");
    // After a failure or a stop nothing starts by itself: the messages that wait stay for the person.
    // Nor for an agent that the person took off the list.
    // A message that came after the stop is a new wish, and takes the others along.
    const wished = live.held === null || live.chat.queue.some(({ id }) => live.held?.has(id) !== true);
    const goesOn = result.state !== "failed" && wished && this.agentsById.has(live.chat.agentId);
    if (goesOn && live.chat.queue.length > 0) this.start(live, live.chat.queue, null);
  }

  // Something for the person to see. A page that shows the chat marks it as seen at once; when none
  // does, a notification goes out.
  private news(live: LiveChat, kind: NewsKind): void {
    const news = live.chat.news + 1;
    this.emit(live, { t: "fields", fields: { news, lastActivityAt: this.at() } });
    if (this.closed) return;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      const agent = this.agentsById.get(live.chat.agentId);
      if (live.removed || agent === undefined || live.chat.seen >= news) return;
      if (kind === "needs-you" && live.chat.turns.at(-1)?.blocks.some(isWaiting) !== true) return;
      this.deps.notify(agent, summaryOf(live.chat), kind);
    }, this.deps.limits.graceMs);
    this.timers.add(timer);
  }
}
