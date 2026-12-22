export const wantsStillness = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Runs once, when enough of the element is on the screen.
export function whenSeen(element: Element, run: () => void, threshold = 0.35): void {
  const watcher = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watcher.disconnect();
      run();
    },
    { threshold },
  );
  watcher.observe(element);
}

export function startReveals(): void {
  if (wantsStillness()) return;
  for (const element of document.querySelectorAll("[data-reveal]")) {
    element.classList.add("is-waiting");
    whenSeen(element, () => element.classList.remove("is-waiting"), 0.2);
  }
}

// The parts of an agent: the list and the drawing light the same part. It goes through them once,
// and then the visitor picks.
export function startParts(): void {
  const list = document.querySelector("[data-parts]");
  if (list === null) return;
  const items = [...list.querySelectorAll<HTMLElement>("[data-part]")];
  const drawn = [...document.querySelectorAll<HTMLElement>("[data-drawn]")];
  const light = (part: string | undefined): void => {
    for (const item of items) item.classList.toggle("is-lit", item.dataset["part"] === part);
    for (const shape of drawn) {
      shape.classList.toggle("is-lit", shape.dataset["drawn"] === part);
      shape.classList.toggle("is-dim", part !== undefined && shape.dataset["drawn"] !== part);
    }
  };
  let timer = 0;
  const pick = (part: string | undefined): void => {
    clearTimeout(timer);
    light(part);
  };
  for (const item of items) {
    item.addEventListener("pointerenter", () => pick(item.dataset["part"]));
    item.addEventListener("click", () => pick(item.dataset["part"]));
    item.addEventListener("pointerleave", () => pick(undefined));
  }
  if (wantsStillness()) return;
  whenSeen(list, () => {
    const next = (index: number): void => {
      light(items[index]?.dataset["part"]);
      if (index < items.length) timer = window.setTimeout(() => next(index + 1), 1500);
    };
    timer = window.setTimeout(() => next(0), 700);
  });
}
