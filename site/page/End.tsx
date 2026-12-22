import { BookOpen } from "lucide-react";
import type { ReactNode } from "react";
import { links } from "../config.ts";
import { Logo, Outside, useSite } from "./site.tsx";

const questions = [
  ["q1", "a1"],
  ["q2", "a2"],
  ["q3", "a3"],
  ["q4", "a4"],
  ["q5", "a5"],
  ["q6", "a6"],
  ["q7", "a7"],
] as const;

export function Questions(): ReactNode {
  const { t } = useSite();
  return (
    <section className="questions" id="questions">
      <h2>{t("questionsTitle")}</h2>
      <div className="answers">
        {questions.map(([question, answer]) => (
          <details key={question}>
            <summary>{t(question)}</summary>
            <p>{t(answer)}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function End(): ReactNode {
  const { language, release, t } = useSite();
  return (
    <>
      <section className="more">
        <BookOpen size={40} strokeWidth={1.6} aria-hidden="true" />
        <div>
          <h2>{t("moreTitle")}</h2>
          <p>{t("moreText")}</p>
        </div>
        <Outside className="button button--quiet" href={links.tutorial(language)}>
          {t("moreLink")}
        </Outside>
      </section>
      <section className="end">
        <Logo size={64} />
        <h2>{t("endTitle")}</h2>
        <a className="button" href="#install">
          {t(release === null ? "heroSoon" : "heroInstall")}
        </a>
      </section>
    </>
  );
}

export function Footer(): ReactNode {
  const { t } = useSite();
  return (
    <footer className="footer">
      <p>
        <Outside href={links.repository}>{t("footerCode")}</Outside>
        <Outside href={links.issues}>{t("footerProblem")}</Outside>
        <Outside href={links.license}>{t("footerLicense")}</Outside>
      </p>
      <p>{t("footerQuiet")}</p>
    </footer>
  );
}
