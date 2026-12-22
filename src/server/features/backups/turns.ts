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

// Gives `late` when the work takes too long, such as in a lost network folder.
export async function inTime<T, L>(work: Promise<T>, late: L, ms = 5_000): Promise<T | L> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = new Promise<L>((done) => {
    timer = setTimeout(() => {
      done(late);
    }, ms);
  });
  try {
    return await Promise.race([work, end]);
  } finally {
    clearTimeout(timer);
  }
}
