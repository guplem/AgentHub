import { useEffect, useState } from "react";
import type { z } from "zod";
import { ApiError } from "../../shared/api.ts";
import type { Press } from "./ui/use-press.ts";
import { useAgain } from "./use-again.ts";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
  }
}

const refusalListeners = new Set<(error: ApiRequestError) => void>();

// Tells the listeners of `onApiRefusal`, also for a refusal that came another way, such as the
// event socket that the server closed.
export function reportApiRefusal(error: ApiRequestError): void {
  for (const listener of refusalListeners) listener(error);
}

// Hears every answer of 401 or 403, such as a device that must pair again. Returns the undo.
export function onApiRefusal(listener: (error: ApiRequestError) => void): () => void {
  refusalListeners.add(listener);
  return () => {
    refusalListeners.delete(listener);
  };
}

async function request<T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    // A small change of a setting still arrives when the person closes the page right after it.
    keepalive: method === "PATCH",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  const value: unknown = text === "" ? undefined : JSON.parse(text);
  if (!response.ok) {
    const parsed = ApiError.safeParse(value);
    const error = new ApiRequestError(
      response.status,
      parsed.success ? parsed.data.error : `HTTP ${String(response.status)}`,
      parsed.success ? (parsed.data.code ?? null) : null,
    );
    if (response.status === 401 || response.status === 403)
      for (const listener of refusalListeners) listener(error);
    throw error;
  }
  return schema.parse(value);
}

// Calls the server API. Every answer is checked by the shared schema of the route.
export const api = {
  get: <T>(path: string, schema: z.ZodType<T>): Promise<T> => request("GET", path, schema),
  post: <T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
    request("POST", path, schema, body),
  put: <T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
    request("PUT", path, schema, body),
  patch: <T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> =>
    request("PATCH", path, schema, body),
  delete: <T>(path: string, schema: z.ZodType<T>): Promise<T> => request("DELETE", path, schema),
};

export interface Loaded<T> {
  readonly data: T | undefined;
  readonly error: string | null;
  // Give it to a button as it is, and the button shows its work.
  readonly reload: Press;
}

export function useApi<T>(path: string, schema: z.ZodType<T>): Loaded<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const { version, loaded, reload } = useAgain();
  useEffect(() => {
    let current = true;
    api.get(path, schema).then(
      (value) => {
        if (!current) return;
        setData(value);
        setError(null);
        loaded();
      },
      (failure: unknown) => {
        if (!current) return;
        setError(failure instanceof Error ? failure.message : String(failure));
        loaded();
      },
    );
    return () => {
      current = false;
    };
  }, [path, schema, version, loaded]);
  return { data, error, reload };
}
