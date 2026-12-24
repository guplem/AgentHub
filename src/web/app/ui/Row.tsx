import type { ReactNode } from "react";
import { useT } from "../i18n/index.ts";
import { Link } from "../router.tsx";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { messages } from "./messages.ts";

interface RowBase {
  // An icon of the app, or a picture such as a logo.
  readonly icon: IconName | { readonly picture: ReactNode };
  readonly title: string;
  // What it is for, in one short line below the title.
  readonly about?: string;
  // How it is now, in a few words. Null while nobody knows.
  readonly note?: string | null;
  // True when nobody could tell how it is.
  readonly failed?: boolean;
  // A small red mark: it needs the person.
  readonly alert?: boolean;
  // Names the row for a test or a capture.
  readonly area?: string;
}

export type RowProps = RowBase &
  (
    | { readonly to: string; readonly onClick?: undefined }
    | { readonly to?: undefined; readonly onClick: () => void }
  );

// One line of a list that leads somewhere: what it is, how it is, and an arrow.
export function Row({
  icon,
  title,
  about,
  note,
  failed = false,
  alert = false,
  area,
  to,
  onClick,
}: RowProps): ReactNode {
  const t = useT(messages);
  const shown = note ?? (failed ? t("rowFailed") : null);
  const inside = (
    <>
      {typeof icon === "string" ? (
        <span className="ui-row__icon">
          <Icon name={icon} size={22} />
        </span>
      ) : (
        icon.picture
      )}
      <span className="ui-row__text">
        <span className="ui-row__name">
          <span className="ui-row__title">{title}</span>
          {about !== undefined && <span className="ui-row__about">{about}</span>}
        </span>
        {shown !== null && <span className="ui-row__note">{shown}</span>}
      </span>
      {alert && (
        <span className="ui-row__alert" role="img" aria-label={t("needsYou")}>
          !
        </span>
      )}
      <Icon name="chevron-right" size={20} className="ui-row__arrow" />
    </>
  );
  return (
    <li className="ui-row-item">
      {to === undefined ? (
        <button type="button" className={cx("ui-row", "press")} data-area={area} onClick={onClick}>
          {inside}
        </button>
      ) : (
        <Link
          to={to}
          className={cx("ui-row", "press")}
          {...(area === undefined ? {} : { "data-area": area })}
        >
          {inside}
        </Link>
      )}
    </li>
  );
}

// The rows of one list, on one card.
export function Rows({ children }: { readonly children: ReactNode }): ReactNode {
  return <ul className="ui-card ui-rows">{children}</ul>;
}
