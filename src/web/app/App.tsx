import type { ReactNode } from "react";
import { EventStreamProvider } from "./events.tsx";
import type { WebFeature } from "./feature.ts";
import { PreferencesProvider } from "./preferences.tsx";
import { RouterProvider } from "./router.tsx";
import { Shell } from "./Shell.tsx";
import { ToastProvider } from "./ui/Toast.tsx";

// Puts the app inside the gates of the features, the first id outermost.
function withGates(features: readonly WebFeature[], app: ReactNode): ReactNode {
  return features
    .filter((feature) => feature.Gate !== undefined)
    .sort((a, b) => b.id.localeCompare(a.id))
    .reduce<ReactNode>((inner, feature) => {
      const Gate = feature.Gate;
      return Gate === undefined ? inner : <Gate key={feature.id}>{inner}</Gate>;
    }, app);
}

export function App({ features }: { readonly features: readonly WebFeature[] }): ReactNode {
  return (
    <PreferencesProvider>
      {withGates(
        features,
        <EventStreamProvider>
          <RouterProvider>
            <ToastProvider>
              <Shell features={features} />
            </ToastProvider>
          </RouterProvider>
        </EventStreamProvider>,
      )}
    </PreferencesProvider>
  );
}
