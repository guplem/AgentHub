// The shape of an example agent of the demo, and how its files are written.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { AgentColor } from "../../../shared/agent-colors.ts";
import type { AgentIcon, EngineName, TrustLevel } from "../../../shared/agents.ts";

export type DemoFiles = Readonly<Record<string, string | Uint8Array>>;

export interface DemoAgent {
  readonly folder: string;
  readonly name: string;
  readonly color: AgentColor;
  readonly icon: AgentIcon;
  readonly engine?: EngineName;
  readonly trust?: TrustLevel;
  readonly backup?: boolean;
  readonly files: DemoFiles;
}

// Writes each file, with the folders it needs. The keys are paths with "/".
export async function writeFiles(root: string, files: DemoFiles): Promise<void> {
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, ...path.split("/"));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}
