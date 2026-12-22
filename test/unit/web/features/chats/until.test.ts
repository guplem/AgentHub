import { expect, test } from "bun:test";
import { translate, type Language } from "../../../../../src/web/app/i18n/define.ts";
import { messages } from "../../../../../src/web/features/chats/messages.ts";
import { untilText } from "../../../../../src/web/features/chats/until.ts";

const now = new Date(2026, 11, 22, 9, 30);
const say = (when: Date, language: Language = "en"): string =>
  untilText(when.toISOString(), now, (key, values) => translate(messages, language, key, values), language)
    // Some versions put a narrow space before AM and PM.
    .replace(/\s/g, " ");

test("the time is on the person's clock, with the day when it is not today", () => {
  expect(say(new Date(2026, 11, 22, 17, 40))).toBe("It works again today at 5:40 PM.");
  expect(say(new Date(2026, 11, 23, 0, 5))).toBe("It works again tomorrow at 12:05 AM.");
  expect(say(new Date(2026, 11, 26, 8, 0))).toBe("It works again on Saturday at 8:00 AM.");
  expect(say(new Date(2027, 0, 4, 8, 0))).toBe("It works again on January 4 at 8:00 AM.");
  expect(say(new Date(2026, 11, 22, 9, 31))).toBe("It works again in a moment.");
  expect(say(new Date(2026, 11, 22, 9, 0))).toBe("It should work again now.");
});

test("in Spanish and in Catalan too", () => {
  const saturday = new Date(2026, 11, 26, 8, 0);
  expect(say(saturday, "es")).toBe("Vuelve a funcionar el sábado a las 8:00.");
  expect(say(saturday, "ca")).toBe("Torna a funcionar dissabte a les 8:00.");
  expect(say(new Date(2027, 0, 4, 8, 0), "ca")).toBe("Torna a funcionar el 4 de gener a les 8:00.");
  expect(say(new Date(2027, 0, 11, 1, 5), "ca")).toBe("Torna a funcionar l'11 de gener a la 1:05.");
  expect(say(new Date(2026, 11, 23, 1, 0), "es")).toBe("Vuelve a funcionar mañana a la 1:00.");
});
