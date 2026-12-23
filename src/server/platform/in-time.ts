/**
 * Gives `late` when the work takes too long, such as a lost network folder or a program that hangs. It clears its
 * timer: one that stays, as with a race against `Bun.sleep`, keeps a process that is done from ending.
 */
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
