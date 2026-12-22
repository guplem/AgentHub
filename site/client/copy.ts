// An old browser, or a page with no secure address, has no clipboard: that is a failure like any other.
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const shownFor = 2600;

// Says "Copied" on the button for a moment.
function say(button: HTMLElement, words: string | undefined): void {
  const label = button.querySelector("span");
  if (label === null || words === undefined) return;
  if (!("usual" in label.dataset)) label.dataset["usual"] = label.textContent;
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
      void copy(code.textContent).then((done) => {
        if (!done) getSelection()?.selectAllChildren(code);
        say(button, button.dataset[done ? "done" : "failed"]);
      });
    });
  }
}

export function startSend(): void {
  // The address that picks the language of whoever opens it.
  const address = new URL("../", location.href.split(/[?#]/)[0]).href;
  for (const part of document.querySelectorAll<HTMLElement>("[data-send]")) {
    part.hidden = false;
    const share = part.querySelector<HTMLElement>("[data-share]");
    const link = part.querySelector<HTMLElement>("[data-copy-link]");
    const shown = part.querySelector<HTMLElement>("[data-address]");
    if (share !== null && typeof navigator.share === "function") {
      share.hidden = false;
      share.addEventListener("click", () => {
        // A person who closes the share sheet is no error.
        navigator.share({ title: "Agent Hub", url: address }).catch(() => undefined);
      });
    }
    link?.addEventListener("click", () => {
      void copy(address).then((done) => {
        if (done) say(link, link.dataset["done"]);
        else if (shown !== null) {
          shown.hidden = false;
          shown.textContent = address;
          getSelection()?.selectAllChildren(shown);
        }
      });
    });
  }
}
