export interface RouteMatch<F> {
  readonly feature: F;
  readonly rest: string;
}

function owns(path: string, pathname: string): boolean {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

// The feature whose path (or one of its other paths) is the longest start of the address. The rest
// is counted from the path that matched.
export function matchRoute<
  F extends { readonly path?: string | undefined; readonly paths?: readonly string[] | undefined },
>(features: readonly F[], pathname: string): RouteMatch<F> | null {
  let best: { match: RouteMatch<F>; length: number } | null = null;
  for (const feature of features) {
    // A feature with no path of its own owns no address.
    const own = feature.path === undefined ? [] : [feature.path, ...(feature.paths ?? [])];
    for (const path of own) {
      if (!owns(path, pathname)) continue;
      if (best !== null && best.length >= path.length) continue;
      const rest = path === "/" ? "/" : pathname.slice(path.length);
      best = { match: { feature, rest: rest === "" ? "/" : rest }, length: path.length };
    }
  }
  return best?.match ?? null;
}
