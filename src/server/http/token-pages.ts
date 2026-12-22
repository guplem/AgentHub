// Pages outside `/api` that a sandboxed frame shows, such as an agent's panel. Such a page has no
// origin, so the browser sends its requests with the origin "null" and no cookie: the device check of
// `/api` cannot know them. The random token in the address is the key instead, and `handle` checks it.
import { guardRequest } from "./guard.ts";
import { json } from "./router.ts";

export interface TokenPages {
  // The start of the address, such as "/panels/". The token comes next.
  readonly prefix: `/${string}/`;
  readonly handle: (request: Request) => Promise<Response>;
}

export async function answerTokenPage(
  pages: TokenPages,
  request: Request,
  allowedHosts: readonly string[],
): Promise<Response> {
  // Everything of the Host/Origin guard holds, but for the origin of a sandboxed page.
  const refused = guardRequest(request, allowedHosts, true);
  if (refused !== null) return json({ error: refused }, 403);
  // These pages only read.
  if (request.method !== "GET" && request.method !== "HEAD")
    return json({ error: "Method not allowed" }, 405);
  return pages.handle(request);
}
