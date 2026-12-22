// Who may use the API. A feature adds a check with `services.checkAccess`; the server runs every
// check on each `/api` request and on the event socket, after the Host/Origin guard.
export type AccessDecision =
  | {
      readonly allowed: true;
      // Asked again before each event on an open socket: true closes the socket, such as for a
      // device that the person removed.
      readonly revoked?: () => boolean;
    }
  | { readonly allowed: false; readonly response: Response };

export type AccessCheck = (request: Request) => AccessDecision | Promise<AccessDecision>;

export interface AccessChecks {
  readonly add: (check: AccessCheck) => () => void;
  readonly run: (request: Request) => Promise<AccessDecision>;
  // The `revoked` of a request that passed.
  readonly revokedOf: (request: Request) => () => boolean;
}

export function accessChecks(): AccessChecks {
  const checks = new Set<AccessCheck>();
  const passed = new WeakMap<Request, () => boolean>();
  return {
    add: (check) => {
      // A wrapper, so that the same function added twice is two checks with two undos.
      const entry: AccessCheck = (request) => check(request);
      checks.add(entry);
      return () => {
        checks.delete(entry);
      };
    },
    run: async (request) => {
      const revokers: (() => boolean)[] = [];
      for (const check of checks) {
        const decision = await check(request);
        if (!decision.allowed) return decision;
        if (decision.revoked !== undefined) revokers.push(decision.revoked);
      }
      if (revokers.length === 0) return { allowed: true };
      const revoked = (): boolean => revokers.some((each) => each());
      passed.set(request, revoked);
      return { allowed: true, revoked };
    },
    revokedOf: (request) => passed.get(request) ?? ((): boolean => false),
  };
}
