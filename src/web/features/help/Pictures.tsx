import type { ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Icon, type IconName } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// The small pictures of the help: round marks with a sign between them.

type Tone = "plain" | "home" | "result";

interface Part {
  readonly icon: IconName;
  readonly tone: Tone;
  readonly name: string;
  readonly line?: string;
}

function Mark({ icon, tone, name, line }: Part): ReactNode {
  return (
    <span className="help-picture__part">
      <span className={`help-picture__mark help-picture__mark--${tone}`}>
        <Icon name={icon} size={30} />
      </span>
      <strong>{name}</strong>
      {line !== undefined && <span className="page__note">{line}</span>}
    </span>
  );
}

function Sign({ icon, name }: { readonly icon?: IconName; readonly name?: string }): ReactNode {
  return (
    <span className={`help-picture__sign${icon === undefined ? " help-picture__sign--word" : ""}`}>
      {icon !== undefined && <Icon name={icon} size={22} />}
      {name}
    </span>
  );
}

export function AgentPicture(): ReactNode {
  const t = useT(messages);
  return (
    <figure className="help-picture" aria-label={t("agentPicture")}>
      <Mark icon="brain" tone="plain" name={t("brain")} line={t("brainText")} />
      <Sign icon="plus" />
      <Mark icon="folder" tone="home" name={t("home")} line={t("homeText")} />
      <Sign icon="arrow-right" />
      <Mark icon="bot" tone="result" name={t("result")} line={t("resultText")} />
    </figure>
  );
}

export function PhonePicture(): ReactNode {
  const t = useT(messages);
  return (
    <figure className="help-picture" aria-label={t("phonePicture")}>
      <Mark icon="smartphone" tone="plain" name={t("phonePhone")} />
      <Sign icon="shield" name={t("phonePrivate")} />
      <Mark icon="laptop" tone="result" name={t("phoneComputer")} />
    </figure>
  );
}

export function BackupsPicture(): ReactNode {
  const t = useT(messages);
  return (
    <figure className="help-picture" aria-label={t("backupsPicture")}>
      <Mark icon="laptop" tone="result" name={t("phoneComputer")} />
      <Sign icon="arrow-right" />
      <Mark icon="drive" tone="home" name={t("backupsDisk")} />
      <Sign name={t("backupsOr")} />
      <Mark icon="cloud" tone="plain" name={t("backupsCloud")} />
    </figure>
  );
}

const rows = [
  { icon: "id-card", name: "nameInfo", file: "AGENTS.md", text: "rowInfo" },
  { icon: "brain", name: "nameMemory", file: "memory", text: "rowMemory" },
  { icon: "sparkles", name: "nameSkills", file: "skills", text: "rowSkills" },
  { icon: "file", name: "nameExports", file: "exports", text: "rowExports" },
  { icon: "panel", name: "namePanel", file: "index.html", text: "rowPanel" },
] as const;

export function FolderPicture(): ReactNode {
  const t = useT(messages);
  return (
    <dl className="help-rows">
      {rows.map((row) => (
        <div key={row.name} className="help-rows__row">
          <span className="help-list__icon">
            <Icon name={row.icon} />
          </span>
          <dt>{t(row.name)}</dt>
          <dd>
            {t(row.text)}
            <span className="help-rows__file">{t("inFolder", { name: row.file })}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
