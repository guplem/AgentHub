// Starts `codex app-server`, OpenAI's interface for custom clients, and introduces Agent Hub.
// Protocol: https://learn.chatgpt.com/docs/app-server. Only its stable part is used.
import { buildInfo } from "../../platform/build.ts";
import { connectRpc, type RpcHandlers, type RpcPeer } from "../../platform/json-rpc.ts";
import type { PipeProcessStarter } from "../../platform/pipe-process.ts";

export interface AppServerOptions {
  readonly command: readonly string[];
  readonly start: PipeProcessStarter;
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
}

// How long the program may take to answer a question about itself.
export const answerTimeoutMs = 60_000;

export async function openAppServer(options: AppServerOptions, handlers: RpcHandlers): Promise<RpcPeer> {
  const peer = connectRpc(
    options.start([...options.command, "app-server"], {
      cwd: options.cwd,
      environment: options.environment,
    }),
    handlers,
  );
  try {
    await peer.request(
      "initialize",
      {
        clientInfo: { name: "agenthub", title: "Agent Hub", version: buildInfo().version },
        capabilities: { experimentalApi: false, requestAttestation: false },
      },
      answerTimeoutMs,
    );
    peer.notify("initialized");
    return peer;
  } catch (error) {
    void peer.close(0);
    throw error;
  }
}
