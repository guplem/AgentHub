// Reads Tailscale on a timer and on demand, publishes the app when it can, and keeps the
// tailnet name allowed by the Host/Origin guard. Adapted from Eva's remote access watcher.
import type { RemoteStatus, RemoteStep } from "../../../shared/remote.ts";
import { enableHttpsPage, tailnetAddress, type TailscaleClient } from "./tailscale.ts";

export interface WatcherOptions {
  readonly client: TailscaleClient;
  readonly port: number;
  readonly allowHost: (host: string) => () => void;
  readonly onChange: (status: RemoteStatus) => void;
}

// `tailscale serve reset` shows no change in `tailscale status`, so a ready address is published
// again now and then.
const republishEveryReads = 20;

export class RemoteWatcher {
  private current: RemoteStatus;
  private reading: Promise<RemoteStatus> | null = null;
  private readsSincePublish = 0;
  private allowed: { readonly host: string; readonly undo: () => void } | null = null;
  private signInLink: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly options: WatcherOptions) {
    this.current = {
      step: "start",
      address: null,
      localAddress: `http://localhost:${String(options.port)}`,
      link: null,
      account: null,
      problem: null,
      busy: false,
    };
  }

  status(): RemoteStatus {
    return this.current;
  }

  // Reads Tailscale now. A read that runs already is shared.
  refresh(): Promise<RemoteStatus> {
    this.reading ??= this.read().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  async signIn(): Promise<RemoteStatus> {
    if (this.current.busy) return this.current;
    this.set({ ...this.current, busy: true });
    try {
      const result = await this.options.client.signIn();
      if (result.link !== null) this.signInLink = result.link;
      await this.reading;
      const after = await this.refresh();
      if (result.problem !== null && after.step === "sign_in")
        this.set({ ...after, problem: result.problem });
    } finally {
      this.set({ ...this.current, busy: false });
    }
    return this.current;
  }

  watch(intervalMs: number): void {
    this.stop();
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), intervalMs);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.allowed?.undo();
    this.allowed = null;
  }

  private async read(): Promise<RemoteStatus> {
    const state = await this.options.client.read().catch((error: unknown) => ({
      kind: "stopped" as const,
      detail: error instanceof Error ? error.message : String(error),
    }));
    const base = { ...this.current, link: null, problem: null, address: null };
    const at = (step: RemoteStep, extra: Partial<RemoteStatus> = {}): RemoteStatus => ({
      ...base,
      step,
      ...extra,
    });
    if (state.kind !== "needs_login") this.signInLink = null;
    if (state.kind === "missing") return this.set(at("install"));
    if (state.kind === "stopped") return this.set(at("start"));
    if (state.kind === "needs_login") {
      this.signInLink = state.loginUrl ?? this.signInLink;
      return this.set(at("sign_in", { link: this.signInLink }));
    }
    const facts = state.facts;
    const account = facts.ownerLogin;
    if (!facts.httpsEnabled) return this.set(at("https", { link: enableHttpsPage, account }));
    const address = tailnetAddress(facts.hostName, this.options.port);
    this.allow(facts.hostName);
    this.readsSincePublish += 1;
    if (
      this.current.step === "ready" &&
      this.current.address === address &&
      this.readsSincePublish < republishEveryReads
    )
      return this.set(at("ready", { address, account }));
    this.readsSincePublish = 0;
    const published = await this.options.client.serve(this.options.port);
    if (published.ok) return this.set(at("ready", { address, account }));
    if (published.link !== null) return this.set(at("https", { link: published.link, account }));
    return this.set(at("failed", { account, problem: published.problem }));
  }

  // The name stays allowed while it does not change: one failed read must not lock phones out,
  // and while Tailscale stops, `tailscale serve` forwards nothing anyway.
  private allow(hostName: string): void {
    const host = this.options.port === 443 ? hostName : `${hostName}:${String(this.options.port)}`;
    if (this.allowed?.host === host) return;
    this.allowed?.undo();
    this.allowed = { host, undo: this.options.allowHost(host) };
  }

  private set(next: RemoteStatus): RemoteStatus {
    const before = this.current;
    this.current = next;
    if (JSON.stringify(before) !== JSON.stringify(next)) this.options.onChange(next);
    return next;
  }
}
