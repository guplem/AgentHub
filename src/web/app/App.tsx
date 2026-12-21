import type { ReactNode } from "react";
import { AgentExtensionsProvider } from "./agents-context.tsx";
import { EventStreamProvider } from "./events.tsx";
import type { WebFeature } from "./feature.ts";
import { PreferencesProvider } from "./preferences.tsx";
import { RouterProvider } from "./router.tsx";
import { Shell } from "./Shell.tsx";
import { ToastProvider } from "./ui/Toast.tsx";

export function App({ features }: { readonly features: readonly WebFeature[] }): ReactNode {
  return (
    <PreferencesProvider>
      <EventStreamProvider>
        <RouterProvider>
          <ToastProvider>
            <AgentExtensionsProvider features={features}>
              <Shell features={features} />
            </AgentExtensionsProvider>
          </ToastProvider>
        </RouterProvider>
      </EventStreamProvider>
    </PreferencesProvider>
  );
}
