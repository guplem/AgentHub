import type { ComponentType } from "react";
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
  readonly nav?: {
    readonly label: TextRef;
    readonly icon: IconName;
    readonly order: number;
  };
}
