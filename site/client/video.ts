// One large button on the video, and the one of the first screen: both play it. The controls of the
// browser come once it plays.
export function startVideo(): void {
  const video = document.querySelector("video");
  const cover = document.querySelector<HTMLElement>(".video__play");
  if (video === null || cover === null) return;
  cover.hidden = false;
  video.controls = false;
  // The button is the one stop of the keyboard until the video plays.
  video.tabIndex = -1;
  const uncover = (): void => {
    cover.hidden = true;
    video.controls = true;
    video.tabIndex = 0;
  };
  video.addEventListener("play", uncover);
  for (const button of document.querySelectorAll("[data-video-play]")) {
    button.addEventListener("click", (event) => {
      // The jump of the link would take the focus away from the video.
      event.preventDefault();
      // A browser that refuses to play still gets its own controls.
      video.play().catch(uncover);
      uncover();
      video.focus({ preventScroll: true });
      video.scrollIntoView({ block: "nearest" });
    });
  }
}
