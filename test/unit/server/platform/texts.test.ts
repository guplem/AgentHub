import { expect, test } from "bun:test";
import { defineMessages, systemLanguage, translate } from "../../../../src/server/platform/texts.ts";

const messages = defineMessages({
  en: { hello: "Hello {name}" },
  es: { hello: "Hola {name}" },
  ca: { hello: "Hola {name}" },
});

test("a text fills its placeholders in the chosen language", () => {
  expect(translate(messages, "es", "hello", { name: "Ana" })).toBe("Hola Ana");
  expect(translate(messages, "en", "hello")).toBe("Hello {name}");
});

test("the system language comes from AGENTHUB_LANG, then LC_ALL and LANG, then the runtime", () => {
  expect(systemLanguage({ AGENTHUB_LANG: "ca", LANG: "es_ES.UTF-8" }, "en-US")).toBe("ca");
  expect(systemLanguage({ LANG: "es_ES.UTF-8" }, "en-US")).toBe("es");
  expect(systemLanguage({ LC_ALL: "ca_ES@valencia" }, "en-US")).toBe("ca");
  expect(systemLanguage({ LANG: "de_DE.UTF-8" }, "es-ES")).toBe("en");
  expect(systemLanguage({}, "ca-ES")).toBe("ca");
  expect(systemLanguage({}, "fr-FR")).toBe("en");
});
