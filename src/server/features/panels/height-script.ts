// The one script that Agent Hub adds at the end of a panel. It tells the page around it how tall the
// content is, so the panel scrolls with the page, as on a phone. A panel that always wants to be
// taller than its frame ("100vh" and a margin) would grow for ever: after two such rounds it stops.
export const heightScript = `(() => {
  let last = 0;
  let resized = false;
  let chases = 0;
  const tell = () => {
    const body = document.body;
    if (!body || chases > 1) return;
    const margin = parseFloat(getComputedStyle(body).marginBottom) || 0;
    const height = Math.ceil(body.getBoundingClientRect().bottom + scrollY + margin);
    chases = resized && height > innerHeight ? chases + 1 : 0;
    resized = false;
    if (height === last || chases > 1) return;
    last = height;
    parent.postMessage({ type: "agenthub.height", height }, "*");
  };
  addEventListener("resize", () => { resized = true; });
  addEventListener("load", tell);
  new ResizeObserver(tell).observe(document.body);
})();
`;
