// JSON-RPC 2.0 with a program, one message per line on its input and output. Both sides may ask and
// tell: the program's own requests go to `handlers.request`.
import type { PipeProcess } from "./pipe-process.ts";

export type RpcRecord = Readonly<Record<string, unknown>>;

// The other side answered with an error, or a handler wants to.
export class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

// The program ended, or did not answer in time.
export class RpcClosedError extends Error {}

export const methodNotFound = -32601;
const internalError = -32603;

export interface RpcHandlers {
  readonly notification: (method: string, params: RpcRecord) => void;
  // Gives the result, or throws an `RpcError`.
  readonly request: (method: string, params: RpcRecord) => Promise<unknown>;
}

export interface RpcPeer {
  request(method: string, params: RpcRecord, timeoutMs?: number): Promise<RpcRecord>;
  notify(method: string, params?: RpcRecord): void;
  // Settles when the program ends.
  readonly closed: Promise<void>;
  close(timeoutMs: number): Promise<void>;
}

// Any JSON value as a record: what is not an object becomes an empty one.
export function recordOf(value: unknown): RpcRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as RpcRecord) : {};
}

// The same for a text and for a list of records.
export function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function listOf(value: unknown): RpcRecord[] {
  return Array.isArray(value) ? value.map(recordOf) : [];
}

interface Pending {
  readonly resolve: (result: RpcRecord) => void;
  readonly reject: (error: Error) => void;
}

export function connectRpc(program: PipeProcess, handlers: RpcHandlers): RpcPeer {
  const pending = new Map<number, Pending>();
  let lastId = 0;
  let ended = false;
  const send = (message: RpcRecord): void => {
    program.write(JSON.stringify({ jsonrpc: "2.0", ...message }));
  };
  const answer = async (id: unknown, method: string, params: RpcRecord): Promise<void> => {
    try {
      send({ id, result: (await handlers.request(method, params)) ?? {} });
    } catch (error) {
      const code = error instanceof RpcError ? error.code : internalError;
      send({ id, error: { code, message: error instanceof Error ? error.message : String(error) } });
    }
  };
  const receive = (line: string): void => {
    let message: RpcRecord;
    try {
      message = recordOf(JSON.parse(line));
    } catch {
      // Not a message, such as a warning that the program prints.
      return;
    }
    const { id, method } = message;
    if (typeof method === "string") {
      const params = recordOf(message["params"]);
      if (id === undefined) handlers.notification(method, params);
      else void answer(id, method, params);
      return;
    }
    const waiting = typeof id === "number" ? pending.get(id) : undefined;
    if (waiting === undefined) return;
    pending.delete(id as number);
    if (message["error"] === undefined) {
      waiting.resolve(recordOf(message["result"]));
      return;
    }
    const error = recordOf(message["error"]);
    const code = typeof error["code"] === "number" ? error["code"] : internalError;
    waiting.reject(new RpcError(code, typeof error["message"] === "string" ? error["message"] : ""));
  };
  const closed = (async (): Promise<void> => {
    try {
      for await (const line of program.lines) receive(line);
    } catch {
      // A broken output is an end too.
    }
    ended = true;
    const words = program.stderrTail().split("\n").at(-1) ?? "";
    for (const waiting of pending.values()) waiting.reject(new RpcClosedError(words || "It ended."));
    pending.clear();
  })();
  return {
    request: (method, params, timeoutMs) => {
      if (ended) return Promise.reject(new RpcClosedError("It ended."));
      lastId += 1;
      const id = lastId;
      return new Promise<RpcRecord>((resolve, reject) => {
        const timer =
          timeoutMs === undefined
            ? undefined
            : setTimeout(() => {
                pending.delete(id);
                reject(new RpcClosedError("It did not answer in time."));
              }, timeoutMs);
        pending.set(id, {
          resolve: (result) => {
            clearTimeout(timer);
            resolve(result);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        });
        send({ id, method, params });
      });
    },
    notify: (method, params) => {
      send({ method, ...(params === undefined ? {} : { params }) });
    },
    closed,
    close: (timeoutMs) => program.close(timeoutMs),
  };
}
