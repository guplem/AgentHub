import { createContext, useContext, type ReactNode } from "react";
import { translate, type Language, type Values } from "../../src/web/app/i18n/define.ts";
import { texts, type TextKey } from "../texts/index.ts";

// What every section needs. React only draws the page when the site is built: the browser gets
// plain HTML, so no component here may use state or effects.
export interface Site {
  readonly language: Language;
  // The version of the latest release.
  readonly release: string;
  // The addresses of the video in this language, and of its first picture.
  readonly video: { readonly film: string; readonly poster: string };
}

// The names of the languages, each in its own language.
export const languageNames: Readonly<Record<Language, string>> = {
  en: "English",
  es: "Español",
  ca: "Català",
};

const SiteContext = createContext<Site | null>(null);

export function SiteProvider({
  site,
  children,
}: {
  readonly site: Site;
  readonly children: ReactNode;
}): ReactNode {
  return <SiteContext value={site}>{children}</SiteContext>;
}

export function useSite(): Site & { readonly t: (key: TextKey, values?: Values) => string } {
  const site = useContext(SiteContext);
  if (site === null) throw new Error("A section of the site needs a SiteProvider around it.");
  return { ...site, t: (key, values) => translate(texts, site.language, key, values) };
}

// A link to another site: it opens a new tab, and says so to a screen reader.
export function Outside({
  href,
  className,
  children,
}: {
  readonly href: string;
  readonly className?: string;
  readonly children: ReactNode;
}): ReactNode {
  const { t } = useSite();
  return (
    <a className={className} href={href} target="_blank" rel="noopener">
      {children}
      <span className="hidden"> ({t("newTab")})</span>
    </a>
  );
}

export function Logo({ size }: { readonly size: number }): ReactNode {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="113" fill="#0F766E" />
      <path
        fill="#fff"
        fillRule="evenodd"
        d="M160 94H352A80 80 0 0 1 432 174V266A80 80 0 0 1 352 346H250L168 420L160 346A80 80 0 0 1 80 266V174A80 80 0 0 1 160 94ZM176 188A32 32 0 1 0 176 252A32 32 0 1 0 176 188ZM256 188A32 32 0 1 0 256 252A32 32 0 1 0 256 188ZM336 188A32 32 0 1 0 336 252A32 32 0 1 0 336 188Z"
      />
    </svg>
  );
}
