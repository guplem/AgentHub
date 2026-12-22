import { useEffect, useState } from "react";
import { RemoteStatus, remoteStatusChanged } from "../../../shared/remote.ts";
import { streamReset } from "../../../shared/events.ts";
import { useApi } from "../../app/api.ts";
import { useEvent, useEventStream } from "../../app/events.tsx";
import type { HealthProblem } from "../../app/feature.ts";
import { text } from "../../app/i18n/define.ts";
import { messages } from "./messages.ts";

const healthy: readonly HealthProblem[] = [];
const broken: readonly HealthProblem[] = [
  {
    id: "remote",
    area: "devices",
    title: text(messages, "healthTitle"),
    text: text(messages, "healthText"),
    action: text(messages, "healthFix"),
    to: "/connect",
  },
];

// Broken only when it worked before: the server remembers that.
export function useRemoteHealth(): readonly HealthProblem[] {
  const loaded = useApi("/api/remote/status", RemoteStatus);
  const [status, setStatus] = useState<RemoteStatus | undefined>(undefined);
  useEffect(() => {
    setStatus(loaded.data);
  }, [loaded.data]);
  useEvent(remoteStatusChanged, setStatus);
  useEventStream((envelope) => {
    if (envelope.type === streamReset.type) loaded.reload();
  });
  return status?.broken === true ? broken : healthy;
}
