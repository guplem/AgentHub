// The pictures `bun run capture` takes: each screen at phone, laptop and desktop width, light and dark.
export const viewports = {
  phone: { width: 390, height: 844 },
  // The page of a small laptop (1366x768), without the frame of the browser.
  laptop: { width: 1366, height: 640 },
  desktop: { width: 1280, height: 800 },
} as const;
export const schemes = ["light", "dark"] as const;
export const locales = { en: "en-US", es: "es-ES", ca: "ca-ES" } as const;

export type ViewportName = keyof typeof viewports;
export type Scheme = (typeof schemes)[number];

export interface Shot {
  readonly screen: string;
  readonly viewport: ViewportName;
  readonly scheme: Scheme;
  readonly file: string;
}

export interface Choice {
  // With none, every screen.
  readonly only?: readonly string[];
  // With none, all.
  readonly viewport?: ViewportName;
  readonly scheme?: Scheme;
}

export function plan(screens: readonly string[], { only = [], viewport, scheme }: Choice = {}): Shot[] {
  const chosen = only.length === 0 ? screens : screens.filter((screen) => only.includes(screen));
  const sizes = viewport === undefined ? (Object.keys(viewports) as ViewportName[]) : [viewport];
  const themes = scheme === undefined ? schemes : [scheme];
  return chosen.flatMap((screen) =>
    sizes.flatMap((size) =>
      themes.map((theme) => ({
        screen,
        viewport: size,
        scheme: theme,
        file: `${screen}-${size}-${theme}.png`,
      })),
    ),
  );
}
