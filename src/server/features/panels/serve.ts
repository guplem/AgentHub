// Answers what a panel asks for: the page, the files of its folder, and the files of Agent Hub under
// `agent-hub/`.
import { stat } from "node:fs/promises";
import type { Agent } from "../../../shared/agents.ts";
import { panelPrefix } from "../../../shared/panels.ts";
import { panelFile, panelFileName } from "./find.ts";
import { heightScript } from "./height-script.ts";
import { panelPolicy } from "./policy.ts";
import { markOf } from "./reads.ts";
import { fontFiles, themeCss } from "./theme.ts";
import type { OpenPanel, PanelTokens } from "./tokens.ts";

const own = "agent-hub/";
const maxPageBytes = 10 * 1024 * 1024;

export interface PanelServing {
  readonly tokens: PanelTokens;
  readonly agent: (id: string) => Promise<Agent | null>;
}

function ownFile(name: string, panel: OpenPanel, agent: Agent): Response | null {
  if (name === "theme.css")
    return new Response(themeCss(panel.theme, agent.color), {
      headers: { "content-type": "text/css; charset=utf-8" },
    });
  if (name === "height.js")
    return new Response(heightScript, { headers: { "content-type": "text/javascript; charset=utf-8" } });
  const font = Object.hasOwn(fontFiles, name) ? fontFiles[name] : undefined;
  return font === undefined
    ? null
    : new Response(Bun.file(font), { headers: { "content-type": "font/woff2" } });
}

// A web page gets Agent Hub's script at its end. The rest of the file stays as the agent wrote it.
async function pageAnswer(path: string, token: string): Promise<Response> {
  const text = await Bun.file(path).text();
  const script = `\n<script src="${panelPrefix}${token}/${own}height.js"></script>\n`;
  return new Response(text + script, { headers: { "content-type": "text/html; charset=utf-8" } });
}

async function folderFile(name: string, panel: OpenPanel, agent: Agent): Promise<Response | null> {
  const path = await panelFile(agent.folder, name);
  // The mark comes before the content, so a change in between is never missed.
  panel.reads.add(name, await markOf(path));
  if (path === null) return null;
  const info = await stat(path).catch(() => null);
  if (info?.isFile() !== true) return null;
  if (/\.html?$/i.test(name)) return info.size > maxPageBytes ? null : pageAnswer(path, panel.token);
  const file = Bun.file(path);
  return new Response(file, { headers: { "content-type": file.type || "application/octet-stream" } });
}

async function find(serving: PanelServing, request: Request): Promise<Response | null> {
  const rest = new URL(request.url).pathname.slice(panelPrefix.length);
  const slash = rest.indexOf("/");
  if (slash < 0) return null;
  const panel = serving.tokens.get(rest.slice(0, slash));
  if (panel === null) return null;
  const name = panelFileName(rest.slice(slash + 1));
  const agent = await serving.agent(panel.agentId);
  if (name === null || agent === null) return null;
  const answer = name.startsWith(own)
    ? ownFile(name.slice(own.length), panel, agent)
    : await folderFile(name, panel, agent);
  answer?.headers.set("content-security-policy", panelPolicy(request.headers.get("host") ?? "", panel.token));
  return answer;
}

export async function servePanel(serving: PanelServing, request: Request): Promise<Response> {
  // Every refusal is the same, so the panel learns nothing about what lies outside its folder.
  const answer =
    (await find(serving, request).catch(() => null)) ??
    new Response("Not found", {
      status: 404,
      headers: { "content-security-policy": "default-src 'none'; sandbox" },
    });
  // A sandboxed page has the origin "null". Only such a page may read the answers.
  answer.headers.set("access-control-allow-origin", "null");
  answer.headers.set("cache-control", "no-store");
  answer.headers.set("referrer-policy", "no-referrer");
  answer.headers.set("x-content-type-options", "nosniff");
  answer.headers.set("x-dns-prefetch-control", "off");
  return answer;
}
