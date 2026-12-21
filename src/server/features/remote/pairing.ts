// Pairing a device that reaches Agent Hub through Tailscale. The device shows a short code, a
// trusted page allows it, and the device collects a token for its cookie. Adapted from Eva's
// device logins (`guplem/eva`, `src/core/remote-access/device-logins.ts`). Only SHA-256 hashes of
// tokens are stored, in the `remote.devices` store.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { PairedDevice, PairingRequest, PairingStarted, PairingState } from "../../../shared/remote.ts";
import { HttpError } from "../../http/router.ts";
import type { JsonStore } from "../../state/store.ts";

export const StoredDevices = z.object({
  devices: z.array(z.object({ hash: z.string(), label: z.string(), createdAt: z.string() })),
});
export type StoredDevices = z.infer<typeof StoredDevices>;

export interface PairingOptions {
  readonly store: JsonStore<StoredDevices>;
  readonly now: () => Date;
  readonly onRequest: (request: PairingRequest) => void;
  readonly onSettled: (id: string, answer: "allow" | "deny" | "expired") => void;
  readonly onDevicesChanged: (count: number) => void;
}

interface Pending {
  readonly request: PairingRequest;
  // Only the waiting device shows the code; the person types it on a trusted page.
  readonly code: string;
  // Where the request came from, so one device holds at most one waiting request.
  readonly source: string;
  readonly secretHash: string;
  readonly expiresAtMs: number;
  answer: { readonly kind: "allow"; readonly collectByMs: number } | { readonly kind: "deny" } | null;
}

const lifetimeMs = 5 * 60_000;
// Each source holds one waiting request; a new one replaces it. A cap on all of them keeps the
// prompt short.
const waitingAtOnce = 5;
// No 0, O, 1 or I: the person compares the code by eye.
const codeLetters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codeLength = 4;
// 64 bits of the hash tell the devices apart; the id never lets anyone in.
const idLength = 16;

export const hashOf = (value: string): string => createHash("sha256").update(value).digest("hex");

// The id of the device that holds this token, as the list of devices shows it.
export const deviceIdOf = (token: string): string => hashOf(token).slice(0, idLength);

function newCode(): string {
  return [...randomBytes(codeLength)].map((byte) => codeLetters[byte % codeLetters.length]).join("");
}

export class DevicePairing {
  private readonly pendingById = new Map<string, Pending>();

  private constructor(
    private readonly options: PairingOptions,
    private devices: StoredDevices["devices"],
  ) {}

  static async open(options: PairingOptions): Promise<DevicePairing> {
    return new DevicePairing(options, (await options.store.read()).devices);
  }

  start(label: string, source: string): PairingStarted {
    const nowMs = this.options.now().getTime();
    this.removeExpired(nowMs);
    for (const [id, entry] of this.pendingById)
      if (entry.source === source && entry.answer === null) {
        this.pendingById.delete(id);
        this.options.onSettled(id, "expired");
      }
    if (this.pending().length >= waitingAtOnce)
      throw new HttpError(429, "Too many devices wait at once. Try again in five minutes.");
    const secret = randomBytes(32).toString("base64url");
    const request: PairingRequest = {
      id: randomUUID(),
      label: label.slice(0, 80),
      expiresAt: new Date(nowMs + lifetimeMs).toISOString(),
    };
    const code = newCode();
    this.pendingById.set(request.id, {
      request,
      code,
      source,
      secretHash: hashOf(secret),
      expiresAtMs: nowMs + lifetimeMs,
      answer: null,
    });
    this.options.onRequest(request);
    return { id: request.id, code, secret, expiresAt: request.expiresAt };
  }

  // Allows the one waiting request whose device shows this code, as the person typed it. False
  // when none or two match; two are rare, and the person then asks again.
  allowByCode(code: string): boolean {
    this.removeExpired(this.options.now().getTime());
    const wanted = code.trim().toUpperCase();
    const found = [...this.pendingById.values()].filter(
      (entry) => entry.answer === null && entry.code === wanted,
    );
    const [match] = found;
    if (found.length !== 1 || match === undefined) return false;
    return this.answer(match.request.id, "allow");
  }

  // The requests that wait for an answer, oldest first.
  pending(): PairingRequest[] {
    this.removeExpired(this.options.now().getTime());
    return [...this.pendingById.values()]
      .filter((entry) => entry.answer === null)
      .map((entry) => entry.request);
  }

  // A trusted page's answer. False when the request is unknown, ended, or already answered.
  answer(id: string, answer: "allow" | "deny"): boolean {
    const nowMs = this.options.now().getTime();
    this.removeExpired(nowMs);
    const entry = this.pendingById.get(id);
    if (entry?.answer !== null) return false;
    entry.answer = answer === "allow" ? { kind: "allow", collectByMs: nowMs + lifetimeMs } : { kind: "deny" };
    this.options.onSettled(id, answer);
    return true;
  }

  // The device that started the request asks for its answer. An allowed request gives a new
  // token once. A wrong secret looks like an ended request.
  async claim(id: string, secret: string): Promise<PairingState & { readonly token?: string }> {
    const nowMs = this.options.now().getTime();
    this.removeExpired(nowMs);
    const entry = this.pendingById.get(id);
    if (entry?.secretHash !== hashOf(secret)) return { state: "expired" };
    if (entry.answer === null) return { state: "pending" };
    this.pendingById.delete(id);
    if (entry.answer.kind === "deny") return { state: "denied" };
    const token = randomBytes(32).toString("base64url");
    const device = {
      hash: hashOf(token),
      label: entry.request.label,
      createdAt: new Date(nowMs).toISOString(),
    };
    await this.change((devices) => [...devices, device]);
    return { state: "allowed", token };
  }

  isValid(token: string): boolean {
    if (token === "") return false;
    return this.hasHash(hashOf(token));
  }

  hasHash(hash: string): boolean {
    return this.devices.some((device) => device.hash === hash);
  }

  list(currentToken: string | null): PairedDevice[] {
    const currentHash = currentToken === null ? null : hashOf(currentToken);
    return this.devices.map((device) => ({
      id: device.hash.slice(0, idLength),
      label: device.label,
      createdAt: device.createdAt,
      current: device.hash === currentHash,
    }));
  }

  async remove(id: string): Promise<boolean> {
    let removed = false;
    await this.change((devices) => {
      const matches = devices.filter((device) => device.hash.slice(0, idLength) === id);
      removed = matches.length === 1;
      return removed ? devices.filter((device) => !matches.includes(device)) : devices;
    });
    return removed;
  }

  // Changes run one after another on the stored list, so two changes never lose one another.
  private async change(edit: (devices: StoredDevices["devices"]) => StoredDevices["devices"]): Promise<void> {
    const seen = { changed: false };
    const saved = await this.options.store.update((current) => {
      const next = edit(current.devices);
      seen.changed = next !== current.devices;
      return { devices: next };
    });
    this.devices = saved.devices;
    // Also wakes every open socket, which closes the socket of a removed device.
    if (seen.changed) this.options.onDevicesChanged(saved.devices.length);
  }

  private removeExpired(nowMs: number): void {
    for (const [id, entry] of this.pendingById) {
      const endMs = entry.answer?.kind === "allow" ? entry.answer.collectByMs : entry.expiresAtMs;
      if (endMs <= nowMs) this.pendingById.delete(id);
    }
  }
}
