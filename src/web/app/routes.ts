export interface RouteMatch<F extends { readonly path: string }> {
  readonly feature: F;
  readonly rest: string;
}

function owns(path: string, pathname: string): boolean {
  if (path === "/") return pathname === "/";
  return pathname === path || pathname.startsWith(`${path}/`);
}

// The feature whose path is the longest start of the address.
export function matchRoute<F extends { readonly path: string }>(
  features: readonly F[],
  pathname: string,
): RouteMatch<F> | null {
  let best: RouteMatch<F> | null = null;
  for (const feature of features) {
    if (!owns(feature.path, pathname)) continue;
    if (best !== null && best.feature.path.length >= feature.path.length) continue;
    const rest = feature.path === "/" ? "/" : pathname.slice(feature.path.length);
    best = { feature, rest: rest === "" ? "/" : rest };
  }
  return best;
}
