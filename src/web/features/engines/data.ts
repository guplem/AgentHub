import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { EngineName } from "../../../shared/engine-port.ts";
import {
  DefaultEngine,
  EngineInfo,
  EngineList,
  InstallState,
  LoginStep,
  ValidateResult,
  defaultEngineChanged,
  engineChanged,
  type LoginInput,
} from "../../../shared/engine-setup.ts";
import { api } from "../../app/api.ts";
import { useConnected, useEvent } from "../../app/events.tsx";
import { sorted, withEngine } from "./flow.ts";
import type { Press } from "../../app/ui/index.ts";
import { useAgain } from "../../app/use-again.ts";

export interface Engines {
  // Null while the list loads.
  readonly list: readonly EngineInfo[] | null;
  readonly defaultEngine: EngineName | null;
  readonly failed: boolean;
  readonly reload: Press;
}

// Every engine with its live state: the list once, then each `engines.changed` event.
export function useEngines(): Engines {
  const [list, setList] = useState<EngineInfo[] | null>(null);
  const [defaultEngine, setDefault] = useState<EngineName | null>(null);
  const [failed, setFailed] = useState(false);
  const { version, loaded, reload } = useAgain();
  // After the connection comes back, events may be missing: load the list again.
  const connected = useConnected();
  // What came while the list was on its way: it is newer than the list.
  const news = useRef<EngineInfo[]>([]);
  useEffect(() => {
    let current = true;
    news.current = [];
    api.get("/api/engines", EngineList).then(
      (came) => {
        if (!current) return;
        setList(sorted(news.current.reduce<EngineInfo[]>(withEngine, came.engines)));
        setDefault(came.default);
        setFailed(false);
        loaded();
      },
      () => {
        if (!current) return;
        setFailed(true);
        loaded();
      },
    );
    return () => {
      current = false;
    };
  }, [version, connected, loaded]);
  useEvent(engineChanged, (info) => {
    news.current = withEngine(news.current, info);
    setList((old) => (old === null ? old : sorted(withEngine(old, info))));
  });
  useEvent(defaultEngineChanged, (data) => {
    setDefault(data.engine);
  });
  return { list, defaultEngine, failed, reload };
}

const path = (name: EngineName, rest = ""): string => `/api/engines/${name}${rest}`;

// The setup actions. Each answer also comes as an event, so the screens follow the events.
export const engineActions = {
  install: (name: EngineName): Promise<InstallState> => api.post(path(name, "/install"), {}, InstallState),
  startLogin: (name: EngineName): Promise<LoginStep> => api.post(path(name, "/login"), {}, LoginStep),
  answer: (name: EngineName, input: LoginInput): Promise<LoginStep> =>
    api.post(path(name, "/login/advance"), input, LoginStep),
  cancelLogin: async (name: EngineName): Promise<void> => {
    await api.delete(path(name, "/login"), z.undefined());
  },
  logout: (name: EngineName): Promise<EngineInfo> => api.post(path(name, "/logout"), {}, EngineInfo),
  validate: (name: EngineName): Promise<ValidateResult> =>
    api.post(path(name, "/validate"), {}, ValidateResult),
  setDefault: (engine: EngineName): Promise<DefaultEngine> =>
    api.put("/api/engines/default", { engine }, DefaultEngine),
  refresh: (name: EngineName): Promise<EngineInfo> => api.get(path(name), EngineInfo),
};
