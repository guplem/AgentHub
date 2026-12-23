// Lets one piece of work run at a time. A restore and the arrival of chats both show chats, and two at
// once would show some of them twice.
export class Turns {
  #last: Promise<unknown> = Promise.resolve();

  run<T>(work: () => Promise<T>): Promise<T> {
    const next = this.#last.then(work);
    this.#last = next.catch(() => undefined);
    return next;
  }
}
