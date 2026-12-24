import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

interface Going {
  readonly replace?: boolean;
  // The page to go back to, such as the chat that a file was opened from. It stays with the address
  // in the browser's history, also across a reload.
  readonly from?: string;
}

interface Router {
  readonly pathname: string;
  readonly from: string | null;
  readonly navigate: (to: string, options?: Going) => void;
}

function readFrom(): string | null {
  const state: unknown = history.state;
  const from = typeof state === "object" && state !== null && "from" in state ? state.from : null;
  // Only a page of the app.
  return typeof from === "string" && /^\/(?!\/)/.test(from) ? from : null;
}

const RouterContext = createContext<Router>({ pathname: "/", from: null, navigate: () => undefined });

// A small router over the History API. Features read the address through `useRouter`.
export function RouterProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [pathname, setPathname] = useState(() => location.pathname);
  const [from, setFrom] = useState(readFrom);
  useEffect(() => {
    const onPop = (): void => {
      setPathname(location.pathname);
      setFrom(readFrom());
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
    };
  }, []);
  const navigate = useCallback((to: string, options: Going = {}) => {
    const state = options.from === undefined ? null : { from: options.from };
    // A tap on the page that is open is no step, or Back would seem to do nothing.
    const here = to === `${location.pathname}${location.search}${location.hash}`;
    if (here && options.from === undefined) {
      scrollTo({ top: 0 });
      return;
    }
    if (here || options.replace === true) history.replaceState(state, "", to);
    else history.pushState(state, "", to);
    setPathname(location.pathname);
    setFrom(readFrom());
    scrollTo({ top: 0 });
  }, []);
  const value = useMemo(() => ({ pathname, from, navigate }), [pathname, from, navigate]);
  return <RouterContext value={value}>{children}</RouterContext>;
}

export function useRouter(): Router {
  return useContext(RouterContext);
}

export interface LinkProps {
  readonly to: string;
  // The page that the next one offers to go back to.
  readonly from?: string;
  readonly className?: string;
  readonly children: ReactNode;
  readonly "aria-current"?: "page";
  readonly "aria-label"?: string;
  readonly "data-area"?: string;
  readonly title?: string;
}

export function Link({ to, from, className, children, ...rest }: LinkProps): ReactNode {
  const { navigate } = useRouter();
  const onClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to, from === undefined ? {} : { from });
  };
  return (
    <a href={to} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}
