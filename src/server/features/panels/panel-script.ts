// The one script that Agent Hub adds to a panel, before the panel's own code. It does three things.
// It tells the page around it how tall the content is, so the panel scrolls with the page, as on a
// phone. It tells when the panel's code fails, so the person sees more than an empty box. And it
// takes away WebRTC, which the policy cannot stop in every browser, and the frames that would bring
// it back: a panel has no way to the internet. A page that tries hard may still find a gap there, so
// the sandbox and the policy stay the real protection.
export const panelScript = `(() => {
  const tellPage = (message) => parent.postMessage(message, "*");
  for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection", "mozRTCPeerConnection", "RTCDataChannel"])
    delete window[name];
  const frames = "iframe, frame, object, embed, fencedframe";
  const clean = () => { for (const each of document.querySelectorAll(frames)) each.remove(); };
  new MutationObserver(clean).observe(document, { childList: true, subtree: true });

  const problem = (detail) => tellPage({ type: "agenthub.problem", detail: String(detail).slice(0, 300) });
  addEventListener("error", (event) => { if (event.message) problem(event.message); });
  addEventListener("unhandledrejection", (event) => problem(event.reason));

  let last = 0;
  let resized = false;
  let chases = 0;
  const tell = () => {
    const body = document.body;
    if (!body) return;
    const margin = parseFloat(getComputedStyle(body).marginBottom) || 0;
    const height = Math.ceil(body.getBoundingClientRect().bottom + scrollY + margin);
    // Content that is always taller than its frame ("100vh" and a margin) would grow for ever: what
    // grows only because the frame grew counts twice at most, until the content itself changes.
    if (resized && height > innerHeight) chases += 1;
    else if (!resized) chases = 0;
    if (height === last || chases > 2) return;
    last = height;
    tellPage({ type: "agenthub.height", height });
  };
  addEventListener("resize", () => {
    resized = true;
    requestAnimationFrame(() => setTimeout(() => { resized = false; }));
  });
  addEventListener("load", tell);
  addEventListener("DOMContentLoaded", () => new ResizeObserver(tell).observe(document.body));
})();
`;

const start = /^\uFEFF?\s*(?:<!--(?:(?!-->)[\s\S])*-->\s*)*<!doctype[^>]*>/i;

// The page with the script as its first code. It goes after the doctype, which must stay first.
export function withPanelScript(page: string, address: string): string {
  const at = start.exec(page)?.[0].length ?? 0;
  return `${page.slice(0, at)}<script src="${address}"></script>${page.slice(at)}`;
}
