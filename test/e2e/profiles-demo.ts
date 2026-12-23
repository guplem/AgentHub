// Several people in the demo, for the specs and the captures, and back to one.
import type { Page } from "@playwright/test";

export const demoPassword = "girasol";

interface Seen {
  readonly view: {
    readonly current: { readonly port: number };
    readonly others: readonly { readonly name: string; readonly port: number }[];
  };
}

const origin = (page: Page): string => new URL(page.url()).origin;

async function seen(page: Page): Promise<Seen> {
  return (await (await page.request.get(`${origin(page)}/api/profiles/access`)).json()) as Seen;
}

export async function addProfiles(page: Page, names: readonly string[], mine = "Laura"): Promise<void> {
  for (const name of names) {
    const answer = await page.request.post(`${origin(page)}/api/profiles`, { data: { name, mine } });
    if (!answer.ok()) throw new Error(`/api/profiles answered ${String(answer.status())}`);
  }
}

export async function setPassword(page: Page, password: string | null): Promise<void> {
  await page.request.put(`${origin(page)}/api/profiles/current/password`, { data: { password } });
}

export async function endProfiles(page: Page): Promise<void> {
  const { view } = await seen(page);
  const host = `http://${new URL(page.url()).hostname}`;
  for (const { port } of [view.current, ...view.others]) {
    const at = `${host}:${String(port)}/api/profiles`;
    await page.request.post(`${at}/unlock`, { data: { password: demoPassword } });
    await page.request.put(`${at}/current/password`, { data: { password: null } });
    // The first one stays: the server says no.
    await page.request.delete(`${at}/current`);
  }
}
