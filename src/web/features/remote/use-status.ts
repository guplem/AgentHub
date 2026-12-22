import { useEffect, useState } from "react";
import { streamReset } from "../../../shared/events.ts";
import { RemoteStatus, remoteStatusChanged } from "../../../shared/remote.ts";
import { useApi } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";

// Where remote access stands, as Agent Hub knows it. It never asks Tailscale: only the guided setup
// does (`useRemoteStatus`).
export function useStatusOnly(): { readonly status: RemoteStatus | undefined; readonly failed: boolean } {
  const loaded = useApi("/api/remote/status", RemoteStatus);
  const [status, setStatus] = useState<RemoteStatus | undefined>(undefined);
  useEffect(() => {
    setStatus(loaded.data);
  }, [loaded.data]);
  useEvent(remoteStatusChanged, setStatus);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) loaded.reload();
  });
  return { status, failed: loaded.error !== null };
}
