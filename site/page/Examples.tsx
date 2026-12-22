import {
  ChefHat,
  Dumbbell,
  FileText,
  GraduationCap,
  NotebookPen,
  PersonStanding,
  Receipt,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import type { TextKey } from "../texts/index.ts";
import { exampleIds, type ExampleId } from "./example-ids.ts";
import { sheets } from "./Sheets.tsx";
import { useSite } from "./site.tsx";

const looks: Readonly<Record<ExampleId, { readonly icon: LucideIcon; readonly color: string }>> = {
  teacher: { icon: GraduationCap, color: "blue" },
  physio: { icon: PersonStanding, color: "teal" },
  recipes: { icon: ChefHat, color: "orange" },
  gym: { icon: Dumbbell, color: "green" },
  invoices: { icon: Receipt, color: "purple" },
  assistant: { icon: NotebookPen, color: "pink" },
};

type Part = "Tab" | "Name" | "Ask1" | "Answer1" | "Ask2" | "Answer2" | "Remembers" | "File";
const keyOf = (id: ExampleId, part: Part): TextKey => `${id}${part}`;

// Six folders. With a script, their tabs switch them; without it, they stand one under the other.
export function Examples(): ReactNode {
  const { t } = useSite();
  return (
    <section className="examples" id="examples">
      <div className="examples__words">
        <h2>{t("examplesTitle")}</h2>
        <p className="lead">{t("examplesLead")}</p>
      </div>
      <div className="folders" data-folders="">
        <div className="folders__tabs" data-label={t("examplesTitle")}>
          {exampleIds.map((id) => {
            const Icon = looks[id].icon;
            return (
              <a key={id} id={`tab-${id}`} className={`tab tint-${looks[id].color}`} href={`#example-${id}`}>
                <Icon size={20} aria-hidden="true" />
                {t(keyOf(id, "Tab"))}
              </a>
            );
          })}
        </div>
        <div className="folders__stack">
          {exampleIds.map((id) => (
            <Folder key={id} id={id} />
          ))}
        </div>
      </div>
      <p className="examples__own">{t("examplesOwn")}</p>
    </section>
  );
}

function Folder({ id }: { readonly id: ExampleId }): ReactNode {
  const { t } = useSite();
  const { icon: Icon, color } = looks[id];
  const Sheet = sheets[id];
  return (
    <article className={`folder tint-${color}`} id={`example-${id}`}>
      <div className="folder__chat">
        <h3>
          <span className="avatar">
            <Icon size={22} aria-hidden="true" />
          </span>
          {t(keyOf(id, "Name"))}
        </h3>
        <p className="bubble bubble--me">
          <span className="hidden">{t("examplesYou")}: </span>
          {t(keyOf(id, "Ask1"))}
        </p>
        <p className="bubble">{t(keyOf(id, "Answer1"))}</p>
        <p className="bubble bubble--me">
          <span className="hidden">{t("examplesYou")}: </span>
          {t(keyOf(id, "Ask2"))}
        </p>
        <p className="bubble">{t(keyOf(id, "Answer2"))}</p>
      </div>
      <div className="folder__leaves">
        <p className="folder__label">{t("examplesLeaves")}</p>
        <div className="folder__sheet">
          <div className="paper">
            <p className="paper__name">
              <FileText size={16} aria-hidden="true" />
              {t(keyOf(id, "File"))}
            </p>
            <Sheet />
          </div>
        </div>
        <p className="note">
          <b>{t("examplesRemembers")}</b>
          {t(keyOf(id, "Remembers"))}
        </p>
      </div>
    </article>
  );
}
