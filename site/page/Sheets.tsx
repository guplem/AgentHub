import type { ReactNode } from "react";
import type { ExampleId } from "./example-ids.ts";
import { useSite } from "./site.tsx";

// What each example leaves behind, drawn on paper.

function Teacher(): ReactNode {
  const { t } = useSite();
  const days = t("teacherDays").split(" ");
  const { reading, plants, music, fractions } = {
    reading: { name: t("teacherReading"), color: "orange" },
    plants: { name: t("teacherScience"), color: "green" },
    music: { name: t("teacherMusic"), color: "purple" },
    fractions: { name: t("teacherFractions"), color: "blue" },
  };
  // The lessons of each day, from the first hour to the last. On the fourth day they go on a trip.
  const week = [
    [fractions, reading, plants],
    [plants, music, reading],
    [reading, fractions, music],
    [],
    [fractions, plants, reading],
  ];
  return (
    <div className="week">
      {days.map((day, index) => (
        <b key={day + String(index)} style={{ gridColumn: index + 1, gridRow: 1 }}>
          {day}
        </b>
      ))}
      {week.flatMap((lessons, day) =>
        lessons.map(({ name, color }, hour) => (
          <span
            key={`${String(day)}-${name}`}
            className={`tint-${color}`}
            style={{ gridColumn: day + 1, gridRow: hour + 2 }}
          >
            {name}
          </span>
        )),
      )}
      <span className="week__trip tint-yellow" style={{ gridColumn: 4, gridRow: "2 / 5" }}>
        {t("teacherMuseum")}
      </span>
    </div>
  );
}

const moves = {
  physioMove1: "M52 12V60M22 24a5 5 0 1 0 .1 0M25 32L34 58M27 36L51 31M25 32L18 60",
  physioMove2:
    "M34 10a5 5 0 1 0 .1 0M34 20V40M34 40L31 54M34 40L37 54M31 54l5 3M37 54l5 3M34 25L46 30M52 14V60M20 60H60",
  physioMove3: "M12 50a5 5 0 1 0 .1 0M18 55L40 40L52 42L54 59M10 60H62",
} as const;

function Physio(): ReactNode {
  const { t } = useSite();
  return (
    <div className="moves">
      {(["physioMove1", "physioMove2", "physioMove3"] as const).map((move) => (
        <div key={move}>
          <svg viewBox="3 3 66 66" aria-hidden="true">
            <path d={moves[move]} />
          </svg>
          <strong>{t(move)}</strong>
          <span>{t("physioTimes")}</span>
        </div>
      ))}
      <p>{t("physioLine")}</p>
    </div>
  );
}

function Recipes(): ReactNode {
  const { t } = useSite();
  return (
    <div className="recipe">
      <svg viewBox="0 0 120 84" aria-hidden="true">
        <ellipse cx="60" cy="76" rx="44" ry="6" fill="#e9dccb" />
        <circle cx="60" cy="42" r="38" fill="#fff" stroke="#e6cdb0" strokeWidth="3" />
        <circle cx="60" cy="42" r="27" fill="#fbf0c4" />
        <g fill="#5fa55a">
          <circle cx="42" cy="34" r="6" />
          <circle cx="46" cy="54" r="6" />
          <circle cx="78" cy="56" r="6" />
          <circle cx="60" cy="24" r="5" />
        </g>
        <path d="M66 32c10-3 16 4 13 11s-13 9-18 4-5-12 5-15z" fill="#fff" />
        <circle cx="68" cy="41" r="5.5" fill="#f0a030" />
      </svg>
      <p className="recipe__facts">
        <span>{t("recipesTime")}</span>
        <span>{t("recipesPeople")}</span>
      </p>
      <p>{t("recipesHave")}</p>
      <b>{t("recipesBuy")}</b>
      <ul className="ticks">
        <li>{t("recipesBuy1")}</li>
        <li>{t("recipesBuy2")}</li>
      </ul>
    </div>
  );
}

function Gym(): ReactNode {
  const { t } = useSite();
  const weights = [32, 35, 40, 42];
  return (
    <div className="lifts">
      <div className="lifts__bars">
        {t("gymMonths")
          .split(" ")
          .map((month, index) => {
            const weight = weights[index] ?? 0;
            return (
              <div key={month}>
                <b>{weight}</b>
                <i style={{ height: `${String((weight - 24) * 6)}px` }} />
                <span>{month}</span>
              </div>
            );
          })}
      </div>
      <strong>{t("gymUp")}</strong>
    </div>
  );
}

function Invoices(): ReactNode {
  const { t } = useSite();
  return (
    <div className="invoice">
      <p>{t("invoicesClient")}</p>
      <dl>
        <dt>{t("invoicesRow")}</dt>
        <dd>{t("invoicesRowPrice")}</dd>
        <dt>{t("invoicesTax")}</dt>
        <dd>{t("invoicesTaxPrice")}</dd>
        <dt className="invoice__total">{t("invoicesTotal")}</dt>
        <dd className="invoice__total">{t("invoicesTotalPrice")}</dd>
      </dl>
    </div>
  );
}

function Assistant(): ReactNode {
  const { t } = useSite();
  const todos = [
    { day: t("assistantToday"), text: t("assistantTodo1") },
    { day: t("assistantThursday"), text: t("assistantTodo2") },
    { day: t("assistantFriday"), text: t("assistantTodo3") },
  ];
  return (
    <ul className="ticks ticks--days">
      {todos.map(({ day, text }) => (
        <li key={day}>
          <b>{day}</b>
          {text}
        </li>
      ))}
    </ul>
  );
}

export const sheets: Readonly<Record<ExampleId, () => ReactNode>> = {
  teacher: Teacher,
  physio: Physio,
  recipes: Recipes,
  gym: Gym,
  invoices: Invoices,
  assistant: Assistant,
};
