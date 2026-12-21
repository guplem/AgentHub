import { z } from "zod";
import type { ApiError } from "../../shared/api.ts";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type ParamNames<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? Name | ParamNames<`/${Rest}`>
  : P extends `${string}:${infer Name}`
    ? Name
    : never;

export type Params<P extends string> = Readonly<Record<ParamNames<P>, string>>;

export interface RouteContext<P extends string, B> {
  readonly params: Params<P>;
  readonly body: B;
  readonly query: URLSearchParams;
  readonly request: Request;
}

export type Handler<P extends string, B> = (context: RouteContext<P, B>) => unknown;

export interface Route {
  readonly method: Method;
  readonly path: string;
  readonly handle: (request: Request, params: Record<string, string>) => Promise<Response>;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(value: unknown, status = 200): Response {
  return Response.json(value, { status });
}

function errorResponse(status: number, error: string, issues?: string[]): Response {
  const body: ApiError = issues === undefined ? { error } : { error, issues };
  return json(body, status);
}

async function readBody<B>(request: Request, schema: z.ZodType<B>): Promise<B> {
  let raw: unknown;
  try {
    const text = await request.text();
    raw = text === "" ? undefined : JSON.parse(text);
  } catch {
    throw new HttpError(400, "Request body is not JSON");
  }
  return schema.parse(raw);
}

function toResponse(value: unknown): Response {
  if (value instanceof Response) return value;
  if (value === undefined) return new Response(null, { status: 204 });
  return json(value);
}

export function respondToError(error: unknown): Response {
  if (error instanceof HttpError) return errorResponse(error.status, error.message);
  if (error instanceof z.ZodError) {
    return errorResponse(
      400,
      "Invalid request body",
      error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    );
  }
  return errorResponse(500, error instanceof Error ? error.message : String(error));
}

function makeRoute<P extends string, B>(
  method: Method,
  path: P,
  schema: z.ZodType<B> | null,
  handler: Handler<P, B>,
): Route {
  return {
    method,
    path,
    handle: async (request, params) => {
      try {
        const body = schema === null ? (undefined as B) : await readBody(request, schema);
        const query = new URL(request.url).searchParams;
        return toResponse(await handler({ params: params as Params<P>, body, query, request }));
      } catch (error) {
        return respondToError(error);
      }
    },
  };
}

export const get = <P extends string>(path: P, handler: Handler<P, undefined>): Route =>
  makeRoute("GET", path, null, handler);
export const del = <P extends string>(path: P, handler: Handler<P, undefined>): Route =>
  makeRoute("DELETE", path, null, handler);
export const post = <P extends string, B>(path: P, schema: z.ZodType<B>, handler: Handler<P, B>): Route =>
  makeRoute("POST", path, schema, handler);
export const put = <P extends string, B>(path: P, schema: z.ZodType<B>, handler: Handler<P, B>): Route =>
  makeRoute("PUT", path, schema, handler);
export const patch = <P extends string, B>(path: P, schema: z.ZodType<B>, handler: Handler<P, B>): Route =>
  makeRoute("PATCH", path, schema, handler);

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const want = pattern.split("/");
  const have = pathname.split("/");
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of want.entries()) {
    const actual = have[index] ?? "";
    if (part.startsWith(":")) {
      if (actual === "") return null;
      try {
        params[part.slice(1)] = decodeURIComponent(actual);
      } catch {
        return null;
      }
    } else if (part !== actual) {
      return null;
    }
  }
  return params;
}

export function createRouter(routes: readonly Route[]): (request: Request) => Promise<Response | null> {
  return async (request) => {
    const pathname = new URL(request.url).pathname;
    let pathKnown = false;
    for (const route of routes) {
      const params = matchPath(route.path, pathname);
      if (params === null) continue;
      pathKnown = true;
      if (route.method === request.method) return route.handle(request, params);
    }
    return pathKnown ? errorResponse(405, "Method not allowed") : null;
  };
}
