// Agents whose files are being replaced. A turn waits until that ends, so nothing that the AI writes
// is lost.
export class Pauses {
  readonly #held = new Map<string, Promise<void>>();

  // Holds the turns that work in this folder until the answer is called.
  hold(folder: string): () => void {
    const end = Promise.withResolvers<undefined>();
    const work = Promise.all([this.#held.get(folder), end.promise]).then(() => {
      if (this.#held.get(folder) === work) this.#held.delete(folder);
    });
    this.#held.set(folder, work);
    return () => {
      end.resolve(undefined);
    };
  }

  // Ends at once when nothing holds the folder.
  async free(folder: string): Promise<void> {
    await this.#held.get(folder);
  }
}
