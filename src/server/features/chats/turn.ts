// Runs one turn of a chat: the engine's events become changes, and the engine's questions wait for
// the person.
import type { Agent } from "../../../shared/agents.ts";
import type { ChatChange } from "../../../shared/chat-changes.ts";
import type { AskAnswerBody, AskOutcome, ChatBlock, TurnFailure } from "../../../shared/chats.ts";
import type { EngineQuestion, TurnEnd } from "../../../shared/engine-events.ts";
import type {
  ApprovalAnswer,
  ApprovalRequest,
  EnginePort,
  QuestionsOutcome,
  TurnHistory,
} from "../../../shared/engine-port.ts";
import type { TurnLevel } from "../../../shared/levels.ts";
import { isTurnEnd } from "../../../shared/engine-events.ts";
import { runGuardedTurn } from "../../engine/turn.ts";
import { HttpError } from "../../http/router.ts";
import { chatError } from "./errors.ts";
import { folderState, madeFiles } from "./files.ts";
import { createRecorder, type Recorder } from "./recorder.ts";

export interface PersonAnswer {
  readonly answer: ApprovalAnswer;
  readonly remember: boolean;
}

// Answers an engine's request for an action outside the folder. `ask` shows it to the person.
export type Approve = (
  agent: Agent,
  request: ApprovalRequest,
  ask: (request: ApprovalRequest) => Promise<PersonAnswer>,
) => Promise<ApprovalAnswer>;

export interface TurnLimits {
  // How long the text waits to go out together.
  readonly flushMs: number;
  // An engine that says nothing for this long is stopped, so it never keeps a chat busy for good.
  readonly silenceMs: number;
  // How long a card waits for the person.
  readonly askMs: number;
}

export interface TurnPlan {
  readonly agent: Agent;
  readonly engine: EnginePort;
  readonly history: TurnHistory;
  readonly prompt: string;
  readonly level: TurnLevel;
  readonly environment: Readonly<Record<string, string>>;
}

export interface TurnHooks {
  readonly emit: (change: ChatChange) => void;
  readonly approve: Approve;
  // The engine's id of the conversation is known.
  readonly onSession: (engineSessionId: string) => void;
  // A card for the person appeared. Gives the undo, called when it is answered or gone.
  readonly onAsk: () => () => void;
  readonly now: () => Date;
  readonly newId: () => string;
}

export interface TurnResult {
  readonly state: "done" | "stopped" | "failed";
  readonly failure: TurnFailure | null;
  readonly files: string[];
}

// A turn that ended before the engine did anything.
export const failed = (kind: TurnFailure["kind"], detail = ""): TurnResult => ({
  state: "failed",
  failure: { kind, detail },
  files: [],
});

type Reply = AskAnswerBody | "expired" | "stopped";

// The longest look at the folder after a turn.
const lookMs = 10_000;

interface Waiting {
  readonly block: Extract<ChatBlock, { t: "approval" | "questions" }>;
  readonly settle: (reply: Reply) => void;
}

function outcomeOf(reply: Reply): AskOutcome {
  if (typeof reply === "string") return reply;
  return ({ allow: "allowed", deny: "denied", answers: "answered", skip: "skipped" } as const)[reply.answer];
}

// Refuses an answer that does not fit its card, such as an option that is not there.
function checkReply(block: Waiting["block"], reply: AskAnswerBody): void {
  const approval = reply.answer === "allow" || reply.answer === "deny";
  if (approval !== (block.t === "approval"))
    throw new HttpError(400, "This answer does not fit the question.");
  if (block.t !== "questions" || reply.answer !== "answers") return;
  const fits =
    reply.answers.length === block.questions.length &&
    reply.answers.every((answer, index) => {
      const question = block.questions[index];
      if (question === undefined) return false;
      if (answer.selected.some((option) => option >= question.options.length)) return false;
      return question.multiSelect || answer.selected.length <= 1;
    });
  if (!fits) throw new HttpError(400, "This answer does not fit the question.");
}

export class RunningTurn {
  private readonly controller = new AbortController();
  private readonly waiting = new Map<string, Waiting>();
  private silence: ReturnType<typeof setTimeout> | null = null;
  private over = false;
  private stopKind: "person" | "silence" | "closing" | null = null;
  private readonly recorder: Recorder;
  // The engine's conversation, until the chat keeps it.
  private session: string | null = null;

  constructor(
    readonly turnId: string,
    private readonly hooks: TurnHooks,
    private readonly limits: TurnLimits,
  ) {
    this.recorder = createRecorder(
      turnId,
      (change) => {
        this.emit(change);
      },
      limits.flushMs,
    );
    this.touch();
  }

  // Ends the turn. The first reason counts.
  stop(kind: "person" | "silence" | "closing"): void {
    if (this.over) return;
    this.stopKind ??= kind;
    this.controller.abort();
  }

  // Gives the person's answer to a card. The first answer counts.
  answer(askId: string, reply: AskAnswerBody): void {
    const waiting = this.waiting.get(askId);
    if (waiting === undefined || this.over || this.controller.signal.aborted)
      throw chatError("already-answered");
    checkReply(waiting.block, reply);
    waiting.settle(reply);
  }

  // Waits for something slow, such as a disk or a program that hangs, but never past a stop.
  async unlessStopped<T>(work: Promise<T>): Promise<T | "stopped"> {
    work.catch(() => undefined);
    const { signal } = this.controller;
    if (signal.aborted) return "stopped";
    let onAbort = (): void => undefined;
    const stop = new Promise<"stopped">((resolve) => {
      onAbort = () => {
        resolve("stopped");
      };
      signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      return await Promise.race([work, stop]);
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  }

  // The turn is over without an engine, or after it.
  end(): void {
    this.over = true;
    if (this.silence !== null) clearTimeout(this.silence);
    this.recorder.endText();
    for (const each of [...this.waiting.values()]) each.settle("stopped");
  }

  async run(plan: TurnPlan): Promise<TurnResult> {
    const before = await this.unlessStopped(folderState(plan.agent.folder));
    if (before === "stopped") return { ...this.resultOf(null), files: [] };
    let end: TurnEnd | null = null;
    try {
      const events = runGuardedTurn(
        plan.engine,
        {
          agentFolder: plan.agent.folder,
          history: plan.history,
          prompt: plan.prompt,
          level: plan.level,
          fullTrust: plan.agent.trust === "full",
          environment: plan.environment,
          requestApproval: (request) =>
            this.hooks.approve(plan.agent, request, (asked) => this.askApproval(asked)),
          askQuestions: (questions) => this.askQuestions(questions),
          signal: this.controller.signal,
        },
        { turnId: this.turnId, now: this.hooks.now },
      );
      for await (const event of events) {
        this.touch();
        if (event.kind === "session_started") this.session = event.engineSessionId;
        this.recorder.handle(event);
        if (isTurnEnd(event)) end = event;
      }
    } finally {
      this.end();
    }
    if (end?.kind === "turn_finished") this.hooks.onSession(end.engineSessionId);
    // A disk that hangs now must not keep the finished answer back.
    const after = await Promise.race([folderState(plan.agent.folder), Bun.sleep(lookMs).then(() => null)]);
    return { ...this.resultOf(end), files: after === null ? [] : madeFiles(before, after) };
  }

  // How a turn ended, in the words of the chat.
  resultOf(end: TurnEnd | null): Omit<TurnResult, "files"> {
    const failed = (kind: TurnFailure["kind"], detail = ""): Omit<TurnResult, "files"> => ({
      state: "failed",
      failure: { kind, detail },
    });
    if (end?.kind === "turn_finished") return { state: "done", failure: null };
    if (end === null || end.stopped === true) {
      if (this.stopKind === "closing") return failed("interrupted");
      if (this.stopKind === "silence") return failed("no-answer");
      if (this.stopKind === "person" || end !== null) return { state: "stopped", failure: null };
      return failed("engine");
    }
    if (end.limit !== undefined) {
      const { kind, until } = end.limit;
      const { state, failure } = failed(kind === "credit" ? "credit" : "limit", end.reason);
      return {
        state,
        failure: failure === null || until === undefined ? failure : { ...failure, until },
      };
    }
    return failed(end.loginExpired === true ? "login" : "engine", end.reason);
  }

  // The chat keeps the engine's conversation only once something was said in it. One that ended
  // before that starts again, with the history of the chat.
  private emit(change: ChatChange): void {
    this.hooks.emit(change);
    if (this.session === null) return;
    const session = this.session;
    this.session = null;
    this.hooks.onSession(session);
  }

  private async askApproval(request: ApprovalRequest): Promise<PersonAnswer> {
    const reply = await this.ask({
      t: "approval",
      id: this.hooks.newId(),
      summary: request.summary,
      actionKind: request.actionKind,
      outcome: null,
    });
    return typeof reply !== "string" && reply.answer === "allow"
      ? { answer: "allow", remember: reply.remember }
      : { answer: "deny", remember: false };
  }

  private async askQuestions(questions: readonly EngineQuestion[]): Promise<QuestionsOutcome> {
    const reply = await this.ask({
      t: "questions",
      id: this.hooks.newId(),
      questions: questions.map((question) => ({
        ...question,
        options: question.options.map((option) => ({ ...option })),
      })),
      outcome: null,
      answers: null,
    });
    if (typeof reply === "string") return "expired";
    if (reply.answer !== "answers") return "declined";
    return reply.answers.map(({ selected, other }) => ({
      selected,
      ...(other === undefined || other.trim() === "" ? {} : { other }),
    }));
  }

  // Shows a card and waits for the person, or for the end of the turn.
  private ask(block: Waiting["block"]): Promise<Reply> {
    if (this.over || this.controller.signal.aborted) return Promise.resolve("stopped");
    this.recorder.endText();
    return new Promise((resolve) => {
      this.emit({ t: "block", turnId: this.turnId, block });
      const undo = this.hooks.onAsk();
      const timer = setTimeout(() => {
        settle("expired");
      }, this.limits.askMs);
      const settle = (reply: Reply): void => {
        if (!this.waiting.delete(block.id)) return;
        clearTimeout(timer);
        undo();
        // The end of the turn settles its cards by itself.
        if (reply !== "stopped")
          this.emit({
            t: "answered",
            turnId: this.turnId,
            askId: block.id,
            outcome: outcomeOf(reply),
            answers: typeof reply !== "string" && reply.answer === "answers" ? reply.answers : null,
          });
        this.touch();
        resolve(reply);
      };
      this.waiting.set(block.id, { block, settle });
      this.touch();
    });
  }

  // The engine gave a sign of life. While a card waits for the person, the silence is not its fault.
  private touch(): void {
    if (this.silence !== null) clearTimeout(this.silence);
    this.silence = null;
    if (this.over || this.waiting.size > 0) return;
    this.silence = setTimeout(() => {
      this.stop("silence");
    }, this.limits.silenceMs);
  }
}
