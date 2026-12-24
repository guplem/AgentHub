// One large button on the video, and the one of the first screen: both play it. The controls of the
// browser come once it plays.
export function startVideo(): void {
  const video = document.querySelector("video");
  const cover = document.querySelector<HTMLElement>(".video__play");
  if (video === null || cover === null) return;
  cover.hidden = false;
  video.controls = false;
  const uncover = (): void => {
    cover.hidden = true;
    video.controls = true;
  };
  video.addEventListener("play", uncover);
  for (const button of document.querySelectorAll("[data-video-play]")) {
    button.addEventListener("click", () => {
      // A browser that refuses to play still gets its own controls.
      video.play().catch(uncover);
      uncover();
      video.focus({ preventScroll: true });
    });
  }
}
