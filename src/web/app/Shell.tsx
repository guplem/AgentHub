import { useEffect, useState, type ReactNode } from "react";
import logo from "../assets/icons/favicon.svg";
import { connectionWords, isLocalPage, openAgainText } from "./connection.ts";
import { useConnected } from "./events.tsx";
import type { WebFeature } from "./feature.ts";
import { useT, useText } from "./i18n/index.ts";
import { LanguagePicker } from "./LanguagePicker.tsx";
import { messages } from "./messages.ts";
import { Link, useRouter } from "./router.tsx";
import { matchRoute } from "./routes.ts";
import { cx } from "./ui/cx.ts";
import { Icon } from "./ui/Icon.tsx";

type Nav = NonNullable<WebFeature["nav"]>;

function NavItem({
  path,
  nav,
  active,
}: {
  readonly path: string;
  readonly nav: Nav;
  readonly active: boolean;
}): ReactNode {
  const label = useText(nav.label);
  return (
    <Link
      to={path}
      className="shell__nav-item press"
      {...(active ? { "aria-current": "page" as const } : {})}
    >
      <span className="shell__nav-icon">
        <Icon name={nav.icon} />
        {nav.useAlert !== undefined && <NavAlert useAlert={nav.useAlert} />}
      </span>
      <span>{label}</span>
    </Link>
  );
}

// A red mark on a navigation item: something behind it needs the person.
function NavAlert({ useAlert }: { readonly useAlert: () => boolean }): ReactNode {
  const t = useT(messages);
  if (!useAlert()) return null;
  return (
    <span className="shell__nav-alert" role="img" aria-label={t("navAlert")}>
      <span aria-hidden="true">!</span>
    </span>
  );
}

// How long the page waits before it explains a lost connection: a short blip needs no words.
const explainAfterMs = 6000;

function Connection(): ReactNode {
  const t = useT(messages);
  const connected = useConnected();
  const [reached, setReached] = useState(false);
  useEffect(() => {
    if (connected) setReached(true);
  }, [connected]);
  // After a while with no answer, the page has tried: say so, as the note below does.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (connected) return;
    const timer = setTimeout(() => {
      setWaited(true);
    }, explainAfterMs);
    return () => {
      clearTimeout(timer);
    };
  }, [connected]);
  const words = connectionWords({
    local: isLocalPage(location.hostname),
    connected,
    tried: reached || waited,
  });
  return (
    <p className="shell__connection" data-connected={connected} role="status">
      {words !== null && (
        <>
          <span className="shell__connection-dot" aria-hidden="true" />
          <span className="shell__connection-words">{t(words)}</span>
        </>
      )}
    </p>
  );
}

// A calm word when the computer stays out of reach. The page connects again by itself.
function Unreachable(): ReactNode {
  const t = useT(messages);
  const connected = useConnected();
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (connected) {
      setLong(false);
      return;
    }
    const timer = setTimeout(() => {
      setLong(true);
    }, explainAfterMs);
    return () => {
      clearTimeout(timer);
    };
  }, [connected]);
  if (connected || !long) return null;
  const here = isLocalPage(location.hostname);
  return (
    <div className="shell__unreachable" role="status">
      <Icon name="wifi-off" />
      <div>
        <p className="shell__unreachable-title">{t(here ? "unreachableHereTitle" : "unreachableTitle")}</p>
        <p>{t(here ? openAgainText(navigator.userAgent) : "unreachableText")}</p>
      </div>
    </div>
  );
}

function NotFound(): ReactNode {
  const t = useT(messages);
  return (
    <section className="page">
      <h1 className="page__title">{t("notFoundTitle")}</h1>
      <p>{t("notFoundText")}</p>
      <Link to="/" className="ui-button ui-button--primary ui-button--md">
        {t("notFoundAction")}
      </Link>
    </section>
  );
}

// The frame of every page: a bar above with the name, which leads home, and at the foot the help and the
// settings. The agents fill the rest.
export function Shell({ features }: { readonly features: readonly WebFeature[] }): ReactNode {
  const t = useT(messages);
  const { pathname } = useRouter();
  const match = matchRoute(features, pathname);
  const navItems = features.flatMap((feature) =>
    feature.nav === undefined
      ? []
      : [{ id: feature.id, path: feature.path, paths: feature.paths, nav: feature.nav }],
  );
  // Another feature may own a page below an entry, such as "/settings/backups": the entry stays marked.
  const active = matchRoute(navItems, pathname)?.feature.id ?? match?.feature.id;
  const Page = match?.feature.Page;
  const focus = match?.feature.focus === true;
  const ownHeader = match?.feature.ownHeader?.(match.rest) === true;
  const itemsAt = (place: Nav["place"]): ReactNode =>
    navItems
      .filter((item) => item.nav.place === place)
      .map((item) => <NavItem key={item.id} path={item.path} nav={item.nav} active={active === item.id} />);
  const brand = (
    <>
      <img src={logo} alt="" width={32} height={32} />
      {t("appName")}
    </>
  );
  return (
    <div className={cx("shell", focus && "shell--focus", ownHeader && "shell--own-header")}>
      <header className="shell__top">
        {focus ? (
          <p className="shell__brand">{brand}</p>
        ) : (
          <Link to="/" className="shell__brand press">
            {brand}
          </Link>
        )}
        <Connection />
        {focus ? (
          <LanguagePicker />
        ) : (
          <>{features.map(({ id, Side }) => (Side === undefined ? null : <Side key={id} />))}</>
        )}
      </header>
      <main className="shell__main">
        <Unreachable />
        {Page === undefined ? <NotFound /> : <Page rest={match?.rest ?? "/"} />}
      </main>
      {!focus && (
        <footer className="shell__foot">
          <nav className="shell__nav" aria-label={t("navigation")}>
            <div className="shell__nav-left">{itemsAt("left")}</div>
            <div className="shell__nav-right">{itemsAt("right")}</div>
          </nav>
        </footer>
      )}
      {features.map(({ id, Overlay }) => (Overlay === undefined ? null : <Overlay key={id} />))}
    </div>
  );
}
