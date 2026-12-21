// The person's GitHub: the login, the private repository, and what the page shows about both.
import type { GitHubStatus } from "../../../../shared/backups.ts";
import { PlaceFailure } from "../problems.ts";
import { GitHubApi, type RepositoryName } from "./api.ts";
import { repositoryName } from "./config.ts";
import { deviceLogin, LoginFailure, type Fetch } from "./login.ts";
import { Remote } from "./remote.ts";
import type { TokenStore } from "./token.ts";

export interface GitHubServiceOptions {
  readonly clientId: string | null;
  readonly fetch: Fetch;
  readonly tokens: TokenStore;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => Date;
  // The line under the name of the repository on GitHub.
  readonly description: string;
  readonly onChange: (status: GitHubStatus) => void;
  // The login is done and the repository is there.
  readonly onConnected: (repo: RepositoryName) => Promise<void>;
}

export class GitHubService {
  readonly #options: GitHubServiceOptions;
  readonly #remotes = new Map<string, Remote>();
  readonly #api: GitHubApi;
  #token: string | null | undefined;
  #status: GitHubStatus;
  #login: { readonly stop: AbortController; readonly ended: Promise<void> } | null = null;

  constructor(options: GitHubServiceOptions) {
    this.#options = options;
    this.#status = {
      state: options.clientId === null ? "not-ready" : "idle",
      code: null,
      link: null,
      problem: null,
    };
    this.#api = new GitHubApi(options.fetch, async () => {
      this.#token ??= await options.tokens.read();
      return this.#token;
    });
  }

  get status(): GitHubStatus {
    return this.#status;
  }

  // One `Remote` per repository, so the copies and a restore know the same newest commit.
  remote(repo: RepositoryName): Remote {
    const key = `${repo.owner}/${repo.name}/${repo.branch}`;
    let remote = this.#remotes.get(key);
    if (remote === undefined) {
      remote = new Remote(this.#api, repo, this.#options.sleep);
      this.#remotes.set(key, remote);
    }
    return remote;
  }

  // Starts a login. The status gives the code to show.
  async connect(): Promise<GitHubStatus> {
    const { clientId } = this.#options;
    if (clientId === null) return this.#status;
    await this.cancel();
    const stop = new AbortController();
    this.#set({ state: "starting", code: null, link: null, problem: null });
    const ended = this.#run(clientId, stop.signal);
    this.#login = { stop, ended };
    return this.#status;
  }

  async cancel(): Promise<GitHubStatus> {
    const login = this.#login;
    this.#login = null;
    login?.stop.abort();
    if (this.#status.state !== "not-ready")
      this.#set({ state: "idle", code: null, link: null, problem: null });
    return Promise.resolve(this.#status);
  }

  async signOut(): Promise<void> {
    this.#token = null;
    await this.#options.tokens.remove();
  }

  // The repository of the backups: the one that is there, or a new private one. A public one with that
  // name is somebody's own page, so the backup takes another name.
  async openRepository(): Promise<RepositoryName> {
    const user = await this.#api.user();
    for (let count = 1; count < 10; count += 1) {
      const name = count === 1 ? repositoryName : `${repositoryName}-${String(count)}`;
      const found = await this.#api.repository(user, name);
      if (found === null) return this.#create(name);
      if (!found.private) continue;
      const repo = { owner: found.owner, name: found.name, branch: found.branch };
      // The person made it by hand and left it empty, or the first commit never came.
      if ((await this.#api.head(repo)) === null) await this.#api.firstFile(repo, this.#options.description);
      return repo;
    }
    throw new PlaceFailure("public");
  }

  async #create(name: string): Promise<RepositoryName> {
    const repo = await this.#api.createRepository(name, this.#options.description);
    // GitHub makes the first commit a moment later.
    for (let attempt = 0; attempt < 10 && (await this.#api.head(repo)) === null; attempt += 1) {
      await this.#options.sleep(500);
    }
    if ((await this.#api.head(repo)) === null) await this.#api.firstFile(repo, this.#options.description);
    return repo;
  }

  async #run(clientId: string, signal: AbortSignal): Promise<void> {
    // The person can stop it at any time.
    const stopped = (): boolean => signal.aborted;
    try {
      this.#token = await deviceLogin({
        clientId,
        signal,
        fetch: this.#options.fetch,
        sleep: this.#options.sleep,
        now: this.#options.now,
        show: (code, link) => {
          if (!stopped()) this.#set({ state: "code", code, link, problem: null });
        },
      });
      if (stopped()) return;
      this.#set({ state: "finishing", code: null, link: null, problem: null });
      await this.#options.tokens.write(this.#token);
      await this.#options.onConnected(await this.openRepository());
      if (!stopped()) this.#set({ state: "idle", code: null, link: null, problem: null });
    } catch (error) {
      if (stopped()) return;
      const problem =
        error instanceof LoginFailure
          ? error.reason
          : error instanceof PlaceFailure && error.reason === "offline"
            ? "offline"
            : "failed";
      this.#set({ state: "failed", code: null, link: null, problem });
    }
  }

  #set(status: GitHubStatus): void {
    this.#status = status;
    this.#options.onChange(status);
  }
}
