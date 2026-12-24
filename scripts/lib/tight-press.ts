import type { Page } from "@playwright/test";

// Under a mouse, everything to press gets a light veil. With no room beside the words, or with a part of
// it cut off, that veil looks broken. Gives a line for each such button that shows on the page.
export const tightPresses = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const room = 2;
    // Where the words really show: a long line ends in "…" at the edge of its own box.
    const shown = (node: Node, button: HTMLElement): { left: number; right: number } | null => {
      const range = document.createRange();
      range.selectNodeContents(node);
      let { left, right } = range.getBoundingClientRect();
      for (let up = node.parentElement; up !== null && up !== button; up = up.parentElement) {
        if (getComputedStyle(up).overflowX === "visible") continue;
        const edge = up.getBoundingClientRect();
        left = Math.max(left, edge.left);
        right = Math.min(right, edge.right);
      }
      return right - left > 1 ? { left, right } : null;
    };
    const found = new Set<string>();
    for (const button of document.querySelectorAll<HTMLElement>("button, .ui-button, .press")) {
      const box = button.getBoundingClientRect();
      // Words with no veil, such as a help question.
      if (box.width === 0 || box.height === 0 || button.matches(".help-link")) continue;
      if (getComputedStyle(button).visibility === "hidden") continue;
      const say = (what: string): void => {
        const words = button.innerText.trim().split("\n")[0] ?? "";
        found.add(`${what}: "${words}" (${button.className})`);
      };
      const inside: { left: number; right: number }[] = [];
      const words = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
      while (words.nextNode() !== null)
        if ((words.currentNode.textContent ?? "").trim() !== "") {
          const place = shown(words.currentNode, button);
          if (place !== null) inside.push(place);
        }
      if (inside.length > 0) {
        const left = Math.min(...inside.map((each) => each.left)) - box.left;
        const right = box.right - Math.max(...inside.map((each) => each.right));
        if (Math.min(left, right) < room)
          say(`${String(Math.round(Math.min(left, right)))}px beside the words`);
      }
      // A picture that touches the edge of the veil.
      for (const picture of button.querySelectorAll("img, .ui-avatar")) {
        const edge = picture.getBoundingClientRect();
        const least = Math.min(edge.top - box.top, box.bottom - edge.bottom, edge.left - box.left);
        if (edge.height > 0 && least < 4) say(`${String(Math.round(least))}px around the picture`);
      }
      if (box.left < -0.5 || box.right > innerWidth + 0.5) say("out of the window");
      // Tabs that do not fit scroll sideways.
      for (let up = button.parentElement; up !== null && button.role !== "tab"; up = up.parentElement) {
        const { overflowX, display } = getComputedStyle(up);
        if (overflowX === "visible" || display === "contents") continue;
        const edge = up.getBoundingClientRect();
        if (up !== document.documentElement && up !== document.body)
          if (box.left < edge.left - 0.5 || box.right > edge.right + 0.5) say(`cut by .${up.className}`);
        break;
      }
    }
    return [...found];
  });
