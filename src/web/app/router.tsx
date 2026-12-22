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

interface Router {
  readonly pathname: string;
  readonly navigate: (to: string, options?: { readonly replace?: boolean }) => void;
}

const RouterContext = createContext<Router>({ pathname: "/", navigate: () => undefined });

// A small router over the History API. Features read the address through `useRouter`.
export function RouterProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [pathname, setPathname] = useState(() => location.pathname);
  useEffect(() => {
    const onPop = (): void => {
      setPathname(location.pathname);
    };
    addEventListener("popstate", onPop);
    return () => {
      removeEventListener("popstate", onPop);
    };
  }, []);
  const navigate = useCallback((to: string, options: { readonly replace?: boolean } = {}) => {
    if (options.replace === true) history.replaceState(null, "", to);
    else history.pushState(null, "", to);
    setPathname(location.pathname);
    scrollTo({ top: 0 });
  }, []);
  const value = useMemo(() => ({ pathname, navigate }), [pathname, navigate]);
  return <RouterContext value={value}>{children}</RouterContext>;
}

export function useRouter(): Router {
  return useContext(RouterContext);
}

export interface LinkProps {
  readonly to: string;
  readonly className?: string;
  readonly children: ReactNode;
  readonly "aria-current"?: "page";
  readonly "aria-label"?: string;
  readonly "data-area"?: string;
}

export function Link({ to, className, children, ...rest }: LinkProps): ReactNode {
  const { navigate } = useRouter();
  const onClick = (event: MouseEvent<HTMLAnchorElement>): void => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(to);
  };
  return (
    <a href={to} className={className} onClick={onClick} {...rest}>
      {children}
    </a>
  );
}
