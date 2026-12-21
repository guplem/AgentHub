import type { ComponentType, ReactNode } from "react";
import type { TextRef } from "./i18n/define.ts";
import type { IconName } from "./ui/Icon.tsx";

export interface PageProps {
  // The part of the address after the feature's path, such as "/abc" for "/agents/abc". "/" for none.
  readonly rest: string;
}

// One web feature. List it in `src/web/features/index.ts`. A feature with `nav` gets a place in
// the navigation, sorted by `order`; a feature without one is reached by its address only.
export interface WebFeature {
  readonly id: string;
  readonly path: string;
  readonly Page: ComponentType<PageProps>;
  // Wraps the whole app, outside the event stream, such as the pairing screen that stands in for
  // the app until the device may use it. Gates nest in the order of the feature ids.
  readonly Gate?: ComponentType<{ readonly children: ReactNode }>;
  // Always shown above the page, such as a prompt that any page may need.
  readonly Overlay?: ComponentType;
  readonly nav?: {
    readonly label: TextRef;
    readonly icon: IconName;
    readonly order: number;
  };
}
