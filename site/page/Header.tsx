import type { ReactNode } from "react";
import { languages } from "../../src/web/app/i18n/define.ts";
import { languageNames, Logo, useSite } from "./site.tsx";

export function Header(): ReactNode {
  const { language, t } = useSite();
  return (
    <header className="header">
      <a className="header__home" href="#content">
        <Logo size={36} />
        <span>Agent Hub</span>
      </a>
      <nav className="header__nav" aria-label={t("menu")}>
        <a href="#agent">{t("navAgent")}</a>
        <a href="#examples">{t("navExamples")}</a>
        <a href="#trust">{t("navTrust")}</a>
        <a href="#install">{t("navInstall")}</a>
      </nav>
      <nav className="languages" aria-label={t("language")}>
        {languages.map((each) => (
          <a
            key={each}
            href={`../${each}/`}
            lang={each}
            hrefLang={each}
            aria-label={`${each.toUpperCase()}, ${languageNames[each]}`}
            aria-current={each === language ? "page" : undefined}
          >
            {each.toUpperCase()}
          </a>
        ))}
      </nav>
    </header>
  );
}
