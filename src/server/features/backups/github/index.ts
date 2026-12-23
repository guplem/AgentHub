import { githubChanged } from "../../../../shared/backups.ts";
import type { Env } from "../../../config.ts";
import { defineMessages, systemLanguage, translate } from "../../../platform/texts.ts";
import type { Services } from "../../../services.ts";
import type { RepositoryName } from "./api.ts";
import { githubClientId } from "./config.ts";
import { fakeGitHub, type FakeGitHub } from "./fake.ts";
import { GitHubService } from "./service.ts";
import { tokenStore, type TokenStore } from "./token.ts";

// The words that the person reads on GitHub.
const messages = defineMessages({
  en: {
    description: "A private copy of my agents, kept by Agent Hub.",
    save: "{agent}: {count} files saved",
    saveOne: "{agent}: 1 file saved",
    saveNone: "{agent}: details saved",
  },
  es: {
    description: "Una copia privada de mis agentes, guardada por Agent Hub.",
    save: "{agent}: {count} archivos guardados",
    saveOne: "{agent}: 1 archivo guardado",
    saveNone: "{agent}: datos guardados",
  },
  ca: {
    description: "Una còpia privada dels meus agents, desada per Agent Hub.",
    save: "{agent}: {count} fitxers desats",
    saveOne: "{agent}: 1 fitxer desat",
    saveNone: "{agent}: dades desades",
  },
});

export function commitMessage(env: Env): (agent: string, files: number) => string {
  const language = systemLanguage(env);
  return (agent, count) =>
    translate(messages, language, count === 0 ? "saveNone" : count === 1 ? "saveOne" : "save", {
      agent,
      count,
    });
}

const fakes = new WeakMap<Services, FakeGitHub>();

// The GitHub in memory of the demo and the tests (`AGENTHUB_GITHUB=fake`), or null.
export function fakeOf(services: Services): FakeGitHub | null {
  if (services.env["AGENTHUB_GITHUB"] !== "fake") return null;
  let fake = fakes.get(services);
  if (fake === undefined) {
    fake = fakeGitHub();
    fakes.set(services, fake);
  }
  return fake;
}

// The Keychain of a Mac can ask for a password after each update of a program with no Apple developer
// account, also when nobody is there. The file is only for this user too.
export const tokensOf = (services: Services): TokenStore =>
  tokenStore(services.paths, fakeOf(services) === null && process.platform !== "darwin" ? Bun.secrets : null);

export function createGitHub(
  services: Services,
  onConnected: (repo: RepositoryName) => Promise<void>,
): GitHubService {
  const fake = fakeOf(services);
  return new GitHubService({
    clientId: fake === null ? githubClientId(services.env) : "fake",
    fetch: (url, init) => (fake === null ? fetch(url, init) : fake.fetch(url, init)),
    tokens: tokensOf(services),
    // The fake answers at once, so its login does not wait long.
    sleep: (ms) => Bun.sleep(fake === null ? ms : Math.min(ms, 50)),
    now: services.now,
    description: translate(messages, systemLanguage(services.env), "description"),
    onChange: (status) => services.bus.publish(githubChanged, status),
    onConnected,
  });
}
