const shownFor = 2600;

// Says "Copied" on the button for a moment.
function say(button: HTMLElement, words: string | undefined): void {
  const label = button.querySelector("span");
  if (label === null || words === undefined) return;
  label.dataset["usual"] ??= label.textContent;
  label.textContent = words;
  button.classList.add("is-done");
  window.setTimeout(() => {
    label.textContent = label.dataset["usual"] ?? "";
    button.classList.remove("is-done");
  }, shownFor);
}

export function startCopy(): void {
  for (const line of document.querySelectorAll("[data-line]")) {
    const code = line.querySelector("code");
    const button = line.querySelector<HTMLElement>("[data-copy]");
    if (code === null || button === null) continue;
    button.hidden = false;
    button.addEventListener("click", () => {
      navigator.clipboard.writeText(code.textContent).then(
        () => say(button, button.dataset["done"]),
        () => {
          // The browser refuses the clipboard: select the line, so Ctrl and C copies it.
          getSelection()?.selectAllChildren(code);
          say(button, button.dataset["failed"]);
        },
      );
    });
  }
}

export function startSend(): void {
  // The address that picks the language of whoever opens it.
  const address = new URL("../", location.href.split(/[?#]/)[0]).href;
  for (const part of document.querySelectorAll<HTMLElement>("[data-send]")) {
    part.hidden = false;
    const share = part.querySelector<HTMLElement>("[data-share]");
    const copy = part.querySelector<HTMLElement>("[data-copy-link]");
    if (share !== null && typeof navigator.share === "function") {
      share.hidden = false;
      share.addEventListener("click", () => {
        // A person who closes the share sheet is no error.
        navigator.share({ title: "Agent Hub", url: address }).catch(() => undefined);
      });
    }
    copy?.addEventListener("click", () => {
      navigator.clipboard.writeText(address).then(
        () => say(copy, copy.dataset["done"]),
        () => say(copy, address),
      );
    });
  }
}
