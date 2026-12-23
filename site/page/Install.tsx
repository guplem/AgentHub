import { Copy, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { installLines, links, type InstallSystem } from "../config.ts";
import { pictureSvg, type PictureName } from "../lib/pictures.ts";
import type { TextKey } from "../texts/index.ts";
import { Outside, useSite } from "./site.tsx";

// The install part: the line of the visitor's system, with its steps. On a phone, no line.
export function Install(): ReactNode {
  const { release } = useSite();
  return (
    <section className="install" id="install" data-install="">
      <Ready version={release} />
    </section>
  );
}

// How the install goes, in three lines and with no command.
function Short(): ReactNode {
  const { t } = useSite();
  return (
    <div className="short">
      <h3>{t("shortTitle")}</h3>
      <ol className="numbers">
        <li>{t("shortStep1")}</li>
        <li>{t("shortStep2")}</li>
        <li>{t("shortStep3")}</li>
      </ol>
    </div>
  );
}

// The script shows the buttons that the browser can use, and fills in the address of the page.
function SendPage(): ReactNode {
  const { t } = useSite();
  return (
    <p className="send" data-send="" hidden>
      <button className="button" type="button" data-share="" hidden>
        <Share2 size={18} aria-hidden="true" />
        {t("share")}
      </button>
      <button className="button button--quiet" type="button" data-copy-link="" data-done={t("linkCopied")}>
        <Copy size={18} aria-hidden="true" />
        <span aria-live="polite">{t("copyLink")}</span>
      </button>
      <output className="send__address" data-address="" hidden />
    </p>
  );
}

const systems = ["windows", "linux", "mac"] as const;

function Ready({ version }: { readonly version: string }): ReactNode {
  const { t } = useSite();
  return (
    <>
      <div className="install__words">
        <h2>{t("installTitle")}</h2>
        <p className="lead">{t("installLead")}</p>
      </div>
      <div className="install__sheet install__sheet--phone" data-only-phone="" hidden>
        <div>
          <h3 className="install__here">{t("phoneHereTitle")}</h3>
          <p className="lead">{t("phoneHereText")}</p>
          <SendPage />
        </div>
        <Short />
      </div>
      <div data-only-computer="">
        <div className="systems" data-systems="" data-label={t("installSystem")}>
          {systems.map((system) => (
            <a key={system} id={`tab-${system}`} href={`#${system}`}>
              {t(system)}
            </a>
          ))}
        </div>
        <Steps system="windows" />
        <Steps system="linux" />
        <Steps system="mac" />
      </div>
      <p className="small install__version">{t("version", { version })}</p>
    </>
  );
}

const steps: Readonly<
  Record<
    InstallSystem,
    readonly { readonly name: TextKey; readonly text: TextKey; readonly picture?: PictureName }[]
  >
> = {
  windows: [
    { name: "win1", text: "win1Text", picture: "start-menu" },
    { name: "win2", text: "win2Text", picture: "powershell-paste" },
    { name: "win3", text: "win3Text", picture: "powershell-working" },
    { name: "win4", text: "win4Text", picture: "browser" },
  ],
  linux: [
    { name: "linux1", text: "linux1Text" },
    { name: "linux2", text: "linux2Text" },
    { name: "linux3", text: "linux3Text" },
  ],
  mac: [
    { name: "mac1", text: "mac1Text", picture: "spotlight" },
    { name: "mac2", text: "mac2Text", picture: "terminal-paste" },
    { name: "mac3", text: "mac3Text", picture: "terminal-working" },
    { name: "mac4", text: "mac4Text", picture: "browser" },
  ],
};

const needs = { windows: "needsText", linux: "linuxNeedsText", mac: "macNeedsText" } as const;

function Steps({ system }: { readonly system: InstallSystem }): ReactNode {
  const { language, t } = useSite();
  const lines = installLines[system];
  return (
    <div className="install__sheet" id={system}>
      {system === "mac" ? (
        <div className="install__testing">
          <h3>{t("macTitle")}</h3>
          <p>{t("macText")}</p>
        </div>
      ) : (
        <h3 className="hidden">{t(system)}</h3>
      )}
      <ol className="guide">
        {steps[system].map(({ name, text, picture }, index) => (
          <li key={name}>
            <div>
              <h4>{t(name)}</h4>
              <p>{t(text)}</p>
              {index === 1 && <Line text={lines.install} system={system} main />}
            </div>
            {picture !== undefined && (
              <div dangerouslySetInnerHTML={{ __html: pictureSvg(picture, language) }} />
            )}
          </li>
        ))}
      </ol>
      <div className="doubt">
        <h4>{t("whyLine")}</h4>
        <p>
          {t("whyLineText")} <Outside href={lines.script}>{t("whyLineLink")}</Outside>
        </p>
      </div>
      <div className="answers">
        {system === "windows" && (
          <Answer question="warn">
            <p>{t("warnText")}</p>
          </Answer>
        )}
        {system === "mac" && (
          <>
            <Answer question="macPaste">
              <p>{t("macPasteText")}</p>
            </Answer>
            <Answer question="macAsks">
              <p>{t("macAsksText")}</p>
            </Answer>
          </>
        )}
        <Answer question="needs">
          <p>{t(needs[system])}</p>
        </Answer>
        <Answer question="remove">
          <p>{t(system === "windows" ? "removeWindowsText" : "removeText")}</p>
          {lines.remove !== undefined && <Line text={lines.remove} system={system} />}
        </Answer>
      </div>
      <p>
        <Outside href={links.installGuide(language, system)}>{t("guide")}</Outside>
      </p>
    </div>
  );
}

function Answer({
  question,
  children,
}: {
  readonly question: TextKey;
  readonly children: ReactNode;
}): ReactNode {
  const { t } = useSite();
  return (
    <details>
      <summary>{t(question)}</summary>
      {children}
    </details>
  );
}

function Line({
  text,
  system,
  main = false,
}: {
  readonly text: string;
  readonly system: InstallSystem;
  readonly main?: boolean;
}): ReactNode {
  const { t } = useSite();
  return (
    <div className="line" data-line="">
      <code>{text}</code>
      <button
        className={main ? "button" : "button button--quiet button--small"}
        type="button"
        data-copy=""
        data-done={t("copied")}
        data-failed={t(system === "mac" ? "copyFailedMac" : "copyFailed")}
        hidden
      >
        <Copy size={18} aria-hidden="true" />
        <span aria-live="polite">{t(main ? "copyLine" : "copy")}</span>
      </button>
    </div>
  );
}
