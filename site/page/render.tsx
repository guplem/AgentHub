import { createHash } from "node:crypto";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { languages, type Language } from "../../src/web/app/i18n/define.ts";
import { siteAddress } from "../config.ts";
import type { Assets } from "../lib/assets.ts";
import { texts } from "../texts/index.ts";
import { Page } from "./Page.tsx";
import { languageNames, Logo, SiteProvider } from "./site.tsx";

const locales: Readonly<Record<Language, string>> = { en: "en_US", es: "es_ES", ca: "ca_ES" };

// Leads to the first language of the browser that the site speaks. Nothing is stored.
const pickScript = `(function(){var l=navigator.languages||[navigator.language||""],k=${JSON.stringify(languages)},r="en";for(var i=0;i<l.length;i++){var p=String(l[i]).toLowerCase().split("-")[0];if(k.indexOf(p)>=0){r=p;break}}location.replace(r+"/"+location.search+location.hash)})()`;

const hashOf = (script: string): string => `'sha256-${createHash("sha256").update(script).digest("base64")}'`;

// The browser itself refuses anything from another site: no fonts, no statistics, no pictures.
function policy(inlineScript: string | undefined): string {
  return [
    "default-src 'none'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "style-src 'unsafe-inline'",
    `script-src 'self'${inlineScript === undefined ? "" : ` ${hashOf(inlineScript)}`}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

const html = (page: ReactElement): string => `<!doctype html>\n${renderToStaticMarkup(page)}\n`;

function Head({
  language,
  up,
  path,
  title,
  script,
  assets,
  noScriptTo,
}: {
  readonly language: Language;
  // The way from the page to the folder of the site: "../" or "".
  readonly up: string;
  readonly path: string;
  readonly title: string;
  readonly script?: string;
  readonly assets: Assets;
  // Where a browser with no script goes.
  readonly noScriptTo?: string;
}): ReactNode {
  const { metaDescription, shareAlt } = texts[language];
  const share = `${siteAddress}share-${language}.png`;
  return (
    <head>
      <meta charSet="utf-8" />
      <meta httpEquiv="Content-Security-Policy" content={policy(script)} />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>{title}</title>
      <meta name="description" content={metaDescription} />
      <link rel="canonical" href={`${siteAddress}${path}`} />
      {languages.map((each) => (
        <link key={each} rel="alternate" hrefLang={each} href={`${siteAddress}${each}/`} />
      ))}
      <link rel="alternate" hrefLang="x-default" href={siteAddress} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Agent Hub" />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={metaDescription} />
      <meta property="og:url" content={`${siteAddress}${path}`} />
      <meta property="og:locale" content={locales[language]} />
      <meta property="og:image" content={share} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={shareAlt} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="theme-color" media="(prefers-color-scheme: light)" content="#e9f0ee" />
      <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#111816" />
      <link rel="icon" type="image/svg+xml" href={`${up}assets/favicon.svg`} />
      <link rel="icon" type="image/png" sizes="32x32" href={`${up}assets/favicon-32.png`} />
      <link rel="apple-touch-icon" href={`${up}assets/apple-touch-icon.png`} />
      <link
        rel="preload"
        as="font"
        type="font/woff2"
        href={`${up}assets/${assets.font.name}`}
        crossOrigin="anonymous"
      />
      <style
        dangerouslySetInnerHTML={{ __html: `${fontFace(`${up}assets/${assets.font.name}`)}${assets.css}` }}
      />
      {script !== undefined && <script dangerouslySetInnerHTML={{ __html: script }} />}
      {noScriptTo !== undefined && (
        <noscript>
          <meta httpEquiv="refresh" content={`0;url=${noScriptTo}`} />
        </noscript>
      )}
    </head>
  );
}

const fontFace = (address: string): string =>
  `@font-face{font-family:"Nunito";font-weight:200 1000;font-display:swap;src:url("${address}") format("woff2")}`;

export interface LanguagePage {
  readonly language: Language;
  readonly release: string;
  readonly assets: Assets;
}

export function renderLanguagePage({ language, release, assets }: LanguagePage): string {
  const { film, poster } = assets.videos[language];
  const video = { film: `../assets/${film.name}`, poster: `../assets/${poster.name}` };
  return html(
    <html lang={language}>
      <Head
        language={language}
        up="../"
        path={`${language}/`}
        title={texts[language].metaTitle}
        assets={assets}
      />
      <body>
        <SiteProvider site={{ language, release, video }}>
          <Page />
        </SiteProvider>
        <script src={`../assets/${assets.script.name}`} defer />
      </body>
    </html>,
  );
}

function LanguageLinks({ to }: { readonly to: (language: Language) => string }): ReactNode {
  return (
    <p className="gate__links">
      {languages.map((language) => (
        <a key={language} className="button button--quiet" lang={language} href={to(language)}>
          {languageNames[language]}
        </a>
      ))}
    </p>
  );
}

// The address that people share. It only leads to a language; its links are for a browser with no script.
export function renderRootPage(assets: Assets): string {
  return html(
    <html lang="en">
      <Head
        language="en"
        up=""
        path=""
        title={texts.en.metaTitle}
        script={pickScript}
        assets={assets}
        noScriptTo="en/"
      />
      <body className="gate">
        <main>
          <Logo size={72} />
          <h1>Agent Hub</h1>
          <LanguageLinks to={(language) => `${language}/`} />
        </main>
      </body>
    </html>,
  );
}

// GitHub Pages shows this page for an unknown address at any depth, so it may use no relative address.
export function renderLostPage(assets: Assets): string {
  return html(
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>Agent Hub</title>
        <style dangerouslySetInnerHTML={{ __html: assets.css }} />
      </head>
      <body className="gate">
        <main>
          <Logo size={72} />
          <h1>Agent Hub</h1>
          {languages.map((language) => (
            <p key={language} lang={language}>
              {texts[language].lostTitle}{" "}
              <a href={`${siteAddress}${language}/`}>{texts[language].lostLink}</a>
            </p>
          ))}
        </main>
      </body>
    </html>,
  );
}
