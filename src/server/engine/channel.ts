// An ordered queue of events that several sources push into and one reader drains, such as the
// SDK stream and its permission callbacks. The reader ends after `close`.
export interface Channel<T> {
  push(value: T): void;
  close(): void;
  readonly values: AsyncIterable<T>;
}

export function createChannel<T>(): Channel<T> {
  const queue: T[] = [];
  let closed = false;
  let wake: (() => void) | null = null;
  const notify = (): void => {
    wake?.();
    wake = null;
  };
  async function* drain(): AsyncGenerator<T> {
    for (;;) {
      const next = queue.shift();
      if (next !== undefined) {
        yield next;
        continue;
      }
      if (closed) return;
      await new Promise<void>((resolve) => {
        wake = resolve;
      });
    }
  }
  return {
    push: (value) => {
      if (closed) return;
      queue.push(value);
      notify();
    },
    close: () => {
      closed = true;
      notify();
    },
    values: drain(),
  };
}
