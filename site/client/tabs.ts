// Turns a row of links to parts of the page into tabs: one part shows, the arrow keys move.
export function makeTabs(row: Element | null, first: string): void {
  if (!(row instanceof HTMLElement)) return;
  const tabs = [...row.querySelectorAll("a")];
  const pairs = tabs.flatMap((tab) => {
    const panel = document.getElementById(tab.hash.slice(1));
    return panel === null ? [] : [{ tab, panel }];
  });
  // Only now may the styles show one part at a time: with a script that did not load, all parts show.
  row.parentElement?.classList.add("has-tabs");
  row.setAttribute("role", "tablist");
  row.setAttribute("aria-label", row.dataset["label"] ?? "");
  const show = (chosen: string): void => {
    for (const { tab, panel } of pairs) {
      const on = panel.id === chosen;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      panel.classList.toggle("is-shown", on);
      panel.classList.toggle("is-away", !on);
    }
  };
  pairs.forEach(({ tab, panel }, index) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panel.id);
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tab.id);
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      show(panel.id);
    });
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: -index - 1 }[event.key];
      if (event.key === " ") {
        event.preventDefault();
        show(panel.id);
      }
      if (step === undefined) return;
      event.preventDefault();
      const next = pairs[(index + step + pairs.length) % pairs.length];
      next?.tab.focus();
      if (next !== undefined) show(next.panel.id);
    });
  });
  const named = location.hash.slice(1);
  show(pairs.some(({ panel }) => panel.id === named) ? named : first);
}
