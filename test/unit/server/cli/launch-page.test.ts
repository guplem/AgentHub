import { afterEach, expect, test } from "bun:test";
import {
  launchHtml,
  pageLanguage,
  serveLaunchPage,
  type LaunchPage,
  type LaunchState,
} from "../../../../src/server/cli/launch-page.ts";

let page: LaunchPage | null = null;
afterEach(async () => {
  await page?.stop();
  page = null;
});

test("the page speaks the first language of the browser that Agent Hub knows", () => {
  expect(pageLanguage("ca-ES,ca;q=0.9,es;q=0.8")).toBe("ca");
  expect(pageLanguage("fr-FR, es;q=0.5")).toBe("es");
  expect(pageLanguage("de")).toBe("en");
  expect(pageLanguage(null)).toBe("en");
});

test("a taken port offers another address first, then another try", () => {
  const html = launchHtml({ kind: "port_taken", port: 7460, fixed: false }, "en");
  expect(html).toContain("Another program on this computer uses the address of Agent Hub.");
  expect(html.indexOf("Use another address")).toBeLessThan(html.indexOf(">Try again<"));
  expect(html).not.toContain("http-equiv");
});

test("a port that the settings fix offers only another try", () => {
  const html = launchHtml({ kind: "port_taken", port: 7999, fixed: true }, "es");
  expect(html).toContain("7999");
  expect(html).toContain("Volver a intentar");
  expect(html).not.toContain("Usar otra dirección");
});

test("the page follows the work: a problem, the button, the start, and then Agent Hub", async () => {
  const now: { state: LaunchState } = { state: { kind: "failed" } };
  const acts: string[] = [];
  page = serveLaunchPage({
    state: () => now.state,
    act: (action) => {
      acts.push(action);
      now.state = { kind: "starting" };
    },
  });
  expect(await (await fetch(page.url)).text()).toContain("Agent Hub did not start");
  const pressed = await fetch(`${page.url}retry`, { method: "POST" });
  expect(acts).toEqual(["retry"]);
  expect(pressed.url).toBe(page.url);
  expect(await pressed.text()).toContain('http-equiv="refresh" content="2"');
  now.state = { kind: "ready", url: "http://127.0.0.1:7461" };
  expect(await (await fetch(page.url)).text()).toContain('content="0; url=http://127.0.0.1:7461"');
  await page.finished;
});

test("without the random part of the address, nothing answers or works", async () => {
  const acts: string[] = [];
  page = serveLaunchPage({ state: () => ({ kind: "failed" }), act: (action) => acts.push(action) });
  const { origin } = new URL(page.url);
  expect((await fetch(`${origin}/`)).status).toBe(404);
  expect((await fetch(`${origin}/retry`, { method: "POST" })).status).toBe(404);
  expect(acts).toEqual([]);
});
