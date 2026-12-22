// The page that a person sees when Agent Hub was opened from the Start menu and does not answer yet.
// Agent Hub itself cannot show it, because it does not run. It has no script: it asks again by itself
// while Agent Hub starts, and each button sends a form. Its address has a random part, so no other
// page can reach it.
import { translate, languages, type Language } from "../platform/texts.ts";
import tokens from "../../web/app/styles/tokens.css" with { type: "text" };
import look from "./launch-page.css" with { type: "text" };
import { messages } from "./messages/launch.ts";

export type LaunchState =
  | { readonly kind: "starting" }
  | { readonly kind: "ready"; readonly url: string }
  // `fixed`: AGENTHUB_PORT decides the port, so Agent Hub cannot choose another one.
  | { readonly kind: "port_taken"; readonly port: number; readonly fixed: boolean }
  | { readonly kind: "failed" };

export type LaunchAction = "retry" | "port";

export interface LaunchPage {
  readonly url: string;
  // Settles when the page went on to Agent Hub.
  readonly finished: Promise<unknown>;
  readonly stop: () => Promise<void>;
}

const refreshSeconds = 2;

// The first language of the browser that Agent Hub speaks, else English.
export function pageLanguage(accepted: string | null): Language {
  for (const part of (accepted ?? "").split(",")) {
    const primary = part.trim().toLowerCase().split(/[-;]/)[0];
    const found = languages.find((language) => language === primary);
    if (found !== undefined) return found;
  }
  return "en";
}

// The app sets its theme with a script. This page follows the system with none.
const dark = /:root\[data-theme="dark"\]\s*\{([^}]*)\}/;
const css = `${tokens.replace(dark, "")}
@media (prefers-color-scheme: dark) { :root {${dark.exec(tokens)?.[1] ?? ""}} }
${look}`;

export function launchHtml(state: LaunchState, language: Language): string {
  const t = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
    translate(messages, language, key, values);
  const button = (action: LaunchAction, kind: "first" | "second"): string =>
    `<form method="post" action="${action}"><button class="${kind}">${t(action === "port" ? "usePort" : "tryAgain")}</button></form>`;
  const view = {
    starting: () => ({
      title: t("startingTitle"),
      head: `<meta http-equiv="refresh" content="${String(refreshSeconds)}">`,
      body: `<p>${t("startingText")}</p><div class="progress"></div>`,
    }),
    // Not a redirect answer: after a form, the policy of the page would stop one to another address.
    ready: () => {
      const url = state.kind === "ready" ? state.url : "";
      return {
        title: t("readyTitle"),
        head: `<meta http-equiv="refresh" content="0; url=${url}">`,
        body: `<a class="button" href="${url}">${t("open")}</a>`,
      };
    },
    port_taken: () => {
      const { port, fixed } = state.kind === "port_taken" ? state : { port: 0, fixed: false };
      return {
        title: t("portTakenTitle"),
        head: "",
        body: fixed
          ? `<p>${t("portTakenText")} ${t("portFixedText", { port })}</p>${button("retry", "first")}`
          : `<p>${t("portTakenText")}</p><p>${t("usePortText")}</p>${button("port", "first")}<p>${t("closeText")}</p>${button("retry", "second")}`,
      };
    },
    failed: () => ({
      title: t("failedTitle"),
      head: "",
      body: `<p>${t("failedText")}</p>${button("retry", "first")}`,
    }),
  }[state.kind]();
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${view.title}</title>
${view.head}
<style>${css}</style>
</head>
<body><main><img src="icon.png" width="56" height="56" alt=""><h1>${view.title}</h1>${view.body}</main></body>
</html>
`;
}

export function serveLaunchPage(options: {
  readonly state: () => LaunchState;
  // Starts the work and returns at once: the next answer shows the new state.
  readonly act: (action: LaunchAction) => void;
  readonly icon?: string | undefined;
}): LaunchPage {
  const base = `/${crypto.randomUUID()}/`;
  const finished = Promise.withResolvers<null>();
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "content-security-policy":
      "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => {
      const { pathname } = new URL(request.url);
      const missing = new Response("", { status: 404 });
      if (!pathname.startsWith(base)) return missing;
      const rest = pathname.slice(base.length);
      if (request.method === "POST" && (rest === "retry" || rest === "port")) {
        options.act(rest);
        return new Response(null, { status: 303, headers: { location: base } });
      }
      if (request.method !== "GET") return missing;
      if (rest === "icon.png" && options.icon !== undefined) return new Response(Bun.file(options.icon));
      // An address of a button that the person loads again goes back to the page.
      if (rest === "retry" || rest === "port") {
        return new Response(null, { status: 303, headers: { location: base } });
      }
      if (rest !== "") return missing;
      const state = options.state();
      if (state.kind === "ready") finished.resolve(null);
      return new Response(launchHtml(state, pageLanguage(request.headers.get("accept-language"))), {
        headers,
      });
    },
  });
  return {
    url: `http://127.0.0.1:${String(server.port)}${base}`,
    finished: finished.promise,
    // Browsers keep a connection open, so a gentle stop would wait for them.
    stop: () => server.stop(true),
  };
}
