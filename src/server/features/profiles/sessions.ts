// The browsers that typed the password of one profile. They live in memory: a restart closes the profile.
const triesBeforeWait = 5;
const waitMs = 30_000;

export class Sessions {
  readonly #tokens = new Set<string>();
  #wrong = 0;
  #waitUntil = 0;
  // Whether the profile had a password at the last look.
  closed = false;

  constructor(private readonly now: () => number) {}

  open(): string {
    const token = crypto.randomUUID();
    this.#tokens.add(token);
    this.#wrong = 0;
    this.#waitUntil = 0;
    return token;
  }

  has(token: string | null): boolean {
    return token !== null && this.#tokens.has(token);
  }

  close(token: string | null): void {
    if (token !== null) this.#tokens.delete(token);
  }

  // After a change of the password.
  clear(): void {
    this.#tokens.clear();
  }

  // Counts a try before its slow check, so many at the same moment count too. The right password starts
  // the count again. After each fifth one, the next must wait.
  tried(): void {
    this.#wrong += 1;
    if (this.#wrong % triesBeforeWait === 0) this.#waitUntil = this.now() + waitMs;
  }

  mustWait(): boolean {
    return this.now() < this.#waitUntil;
  }
}
