import { useCallback, useEffect, useState } from "react";
import type { z } from "zod";
import { ApiError } from "../../shared/api.ts";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  const value: unknown = text === "" ? undefined : JSON.parse(text);
  if (!response.ok) {
    const parsed = ApiError.safeParse(value);
    throw new ApiRequestError(
      response.status,
      parsed.success ? parsed.data.error : `HTTP ${String(response.status)}`,
    );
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
  readonly reload: () => void;
}

export function useApi<T>(path: string, schema: z.ZodType<T>): Loaded<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    api.get(path, schema).then(
      (value) => {
        if (!current) return;
        setData(value);
        setError(null);
      },
      (failure: unknown) => {
        if (current) setError(failure instanceof Error ? failure.message : String(failure));
      },
    );
    return () => {
      current = false;
    };
  }, [path, schema, version]);
  const reload = useCallback(() => {
    setVersion((value) => value + 1);
  }, []);
  return { data, error, reload };
}
