// What the pictures of README.md show, and the pages that `scripts/readme-image.ts` photographs.
import type { ViewportName } from "./capture-plan.ts";

interface ReadmeShot {
  // A screen of `test/e2e/screens/`.
  readonly screen: string;
  readonly viewport: ViewportName;
  // The name of the picture in docs/images/, for a shot that is a picture of its own.
  readonly file?: string;
}

export const readmeShots = {
  chat: { screen: "chat-answer", viewport: "desktop" },
  agents: { screen: "my-agents", viewport: "phone" },
  panel: { screen: "panel-gym", viewport: "phone" },
  setup: { screen: "setup-agent-choose", viewport: "phone", file: "setup" },
  question: { screen: "chat-approval", viewport: "phone", file: "chat" },
  classPanel: { screen: "panel-class", viewport: "phone", file: "panel" },
} as const satisfies Record<string, ReadmeShot>;

const page = (style: string, body: string): string =>
  `<!doctype html><meta charset="utf-8"><style>body { margin: 0; } img { display: block; } ${style}</style>${body}`;

// A window with a chat, between a phone with "My agents" and a phone with an agent's panel, on the
// soft background of Cercano with shapes in the agents' colours.
export function heroPage(chat: string, agents: string, panel: string): string {
  return page(
    `
    #picture { position: relative; width: 1400px; height: 800px; overflow: hidden; border-radius: 36px;
      background: linear-gradient(135deg, #e3efec 0%, #f1f6f4 48%, #e6eefb 100%); }
    .shape { position: absolute; border-radius: 50%; }
    .window, .phone { position: absolute; overflow: hidden; background: #e9f0ee; }
    .window { left: 146px; top: 82px; width: 1000px; border-radius: 22px;
      box-shadow: 0 30px 70px rgba(31, 42, 40, 0.2), 0 4px 14px rgba(31, 42, 40, 0.08); }
    .window img { width: 100%; }
    .bar { display: flex; gap: 8px; padding: 13px 18px; background: #ffffff; }
    .bar i { width: 11px; height: 11px; border-radius: 50%; background: #c9d6d2; }
    .phone { box-sizing: content-box; width: 262px; height: 567px; border: 9px solid #1f2a28; border-radius: 44px;
      box-shadow: 0 34px 60px rgba(31, 42, 40, 0.3); }
    .phone img { width: 100%; }
    .left { left: 40px; top: 176px; transform: rotate(-4deg); }
    .right { right: 40px; top: 150px; transform: rotate(4deg); }`,
    `<div id="picture">
      <span class="shape" style="left:-130px;top:-170px;width:520px;height:520px;background:#d3f0ec"></span>
      <span class="shape" style="right:-110px;bottom:-190px;width:560px;height:560px;background:#d9f2e3"></span>
      <span class="shape" style="right:90px;top:-120px;width:300px;height:300px;background:#fde7d1"></span>
      <span class="shape" style="left:120px;bottom:-150px;width:330px;height:330px;background:#e8e0fb"></span>
      <div class="window"><div class="bar"><i></i><i></i><i></i></div><img src="${chat}"></div>
      <div class="phone left"><img src="${agents}"></div>
      <div class="phone right"><img src="${panel}"></div>
    </div>`,
  );
}

// The first screen of a phone, with round corners.
export function phonePage(capture: string): string {
  return page(
    `#picture { box-sizing: border-box; width: 390px; height: 760px; overflow: hidden; border-radius: 28px;
      border: 1px solid #c9d6d2; } img { width: 388px; }`,
    `<div id="picture"><img src="${capture}"></div>`,
  );
}
