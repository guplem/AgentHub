import type { ReactNode } from "react";
import type { HelpTopic } from "../../app/help.tsx";
import { useT } from "../../app/i18n/index.ts";
import { usePreferences } from "../../app/preferences.tsx";
import { Link } from "../../app/router.tsx";
import { Icon, type IconName } from "../../app/ui/index.ts";
import { EngineNeeds } from "../engines/index.tsx";
import { messages } from "./messages.ts";
import { AgentPicture, BackupsPicture, FolderPicture, PhonePicture } from "./Pictures.tsx";

type Key = keyof (typeof messages)["en"];

// One piece of a page, from top to bottom.
type Piece =
  | { readonly p: Key }
  | { readonly steps: readonly Key[] }
  | { readonly question: Key; readonly answer: Key }
  | { readonly Picture: () => ReactNode }
  | { readonly links: readonly { readonly to: string; readonly label: Key; readonly icon: IconName }[] };

export const helpIcons: Readonly<Record<HelpTopic, IconName>> = {
  agent: "bot",
  folder: "folder-open",
  good: "sparkles",
  phone: "smartphone",
  backups: "drive",
  red: "warning",
  ai: "brain",
  level: "gauge",
  privacy: "shield",
};

const pages: Readonly<Record<HelpTopic, readonly Piece[]>> = {
  agent: [
    { p: "agent1" },
    { p: "agent2" },
    { Picture: AgentPicture },
    { p: "agent3" },
    { p: "agent4" },
    { links: [{ to: "/agents/new", label: "goodLink", icon: "plus" }] },
  ],
  folder: [{ p: "folder1" }, { Picture: FolderPicture }, { p: "folder2" }],
  good: [
    { steps: ["good1", "good2", "good3", "good4", "good5"] },
    { links: [{ to: "/agents/new", label: "goodLink", icon: "plus" }] },
  ],
  phone: [
    { p: "phone1" },
    { Picture: PhonePicture },
    { steps: ["phoneStep1", "phoneStep2", "phoneStep3", "phoneStep4"] },
    { links: [{ to: "/connect", label: "phoneLink", icon: "smartphone" }] },
  ],
  backups: [
    { p: "backups1" },
    { Picture: BackupsPicture },
    { p: "backups2" },
    { p: "backups3" },
    { p: "backups4" },
    {
      links: [
        { to: "/settings/backups", label: "backupsLink", icon: "drive" },
        { to: "/settings/backups/restore", label: "restoreLink", icon: "history" },
      ],
    },
  ],
  red: [
    { p: "red1" },
    { steps: ["redStep1", "redStep2", "redStep3"] },
    { links: [{ to: "/settings", label: "redLink", icon: "settings" }] },
    { question: "redPageTitle", answer: "redPageText" },
    { question: "redPhoneTitle", answer: "redPhoneText" },
    { question: "redUpdateTitle", answer: "redUpdateText" },
    { Picture: InstallLink },
  ],
  ai: [
    { p: "ai1" },
    { Picture: EngineNeeds },
    { p: "ai2" },
    { p: "ai3" },
    { links: [{ to: "/settings/engines", label: "aiLink", icon: "brain" }] },
  ],
  level: [
    { p: "level1" },
    { question: "levelBasic", answer: "levelBasicText" },
    { question: "levelNormal", answer: "levelNormalText" },
    { question: "levelMaximum", answer: "levelMaximumText" },
    { p: "level2" },
  ],
  privacy: [{ p: "privacy1" }, { p: "privacy2" }, { p: "privacy3" }, { p: "privacy4" }, { p: "privacy5" }],
};

// The install guide, on the page of the project, in the person's language.
function InstallLink(): ReactNode {
  const t = useT(messages);
  const { language } = usePreferences();
  return (
    <a
      href={`https://github.com/guplem/AgentHub/blob/main/docs/install/${language}.md`}
      target="_blank"
      rel="noreferrer"
      className="help-link"
    >
      <Icon name="external-link" size={20} />
      <span>{t("installLink")}</span>
    </a>
  );
}

// `inPlace` leaves out the links to other pages of the app, for a dialog over something unfinished.
export function HelpPage({
  topic,
  inPlace = false,
}: {
  readonly topic: HelpTopic;
  readonly inPlace?: boolean;
}): ReactNode {
  const t = useT(messages);
  return pages[topic].map((piece, index) => {
    const key = `${topic}-${String(index)}`;
    if ("p" in piece) return <p key={key}>{t(piece.p)}</p>;
    if ("Picture" in piece) return <piece.Picture key={key} />;
    if ("steps" in piece)
      return (
        <ol key={key} className="help-steps">
          {piece.steps.map((step) => (
            <li key={step}>
              <span>{t(step)}</span>
            </li>
          ))}
        </ol>
      );
    if ("question" in piece)
      return (
        <div key={key} className="help-question">
          <h2 className="page__heading">{t(piece.question)}</h2>
          <p>{t(piece.answer)}</p>
        </div>
      );
    if (inPlace) return null;
    return (
      <div key={key} className="actions">
        {piece.links.map((link) => (
          <Link key={link.to} to={link.to} className="ui-button ui-button--secondary ui-button--md">
            <Icon name={link.icon} size={20} />
            <span className="ui-button__text">{t(link.label)}</span>
          </Link>
        ))}
      </div>
    );
  });
}
