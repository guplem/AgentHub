import { wantsStillness, whenSeen } from "./reveal.ts";

const tail = 1200;

// Plays the scene of the first screen: each part comes in at its `data-at` and leaves at its
// `data-until`. It plays once. The visitor can go to its end, or play it again.
export function startScene(): void {
  const scene = document.querySelector<HTMLElement>("[data-scene]");
  const control = document.querySelector<HTMLElement>("[data-scene-control]");
  if (scene === null || control === null || wantsStillness()) return;
  const parts = [...scene.querySelectorAll<HTMLElement>("[data-at]")].map((element) => ({
    element,
    at: Number(element.dataset["at"]),
    until: Number(element.dataset["until"] ?? Infinity),
  }));
  const end = Math.max(...parts.map(({ at }) => at)) + tail;
  let frame = 0;
  let before = 0;
  let played = 0;

  const draw = (time: number): void => {
    for (const { element, at, until } of parts) element.classList.toggle("is-in", time >= at && time < until);
  };
  const stop = (): void => {
    cancelAnimationFrame(frame);
    draw(end);
    scene.classList.remove("is-playing");
    control.classList.remove("is-playing");
  };
  const step = (now: number): void => {
    // A tab in the background gives no frames, so the scene waits for the visitor.
    played += Math.min(now - before, 100);
    before = now;
    draw(played);
    if (played >= end) stop();
    else frame = requestAnimationFrame(step);
  };
  const play = (): void => {
    played = 0;
    before = performance.now();
    scene.classList.add("is-playing");
    control.classList.add("is-playing");
    frame = requestAnimationFrame(step);
  };

  scene.classList.add("is-ready");
  draw(0);
  control.hidden = false;
  control.addEventListener("click", () => (control.classList.contains("is-playing") ? stop() : play()));
  whenSeen(scene, play, 0.25);
}
