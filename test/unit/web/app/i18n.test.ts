import { expect, test } from "bun:test";
import { defineMessages, format, placeholders, translate } from "../../../../src/web/app/i18n/define.ts";
import { pickLanguage } from "../../../../src/web/app/i18n/language.ts";

const messages = defineMessages({
  en: { hello: "Hello, {name}", agents: "{count} agents" },
  es: { hello: "Hola, {name}", agents: "{count} agentes" },
  ca: { hello: "Hola, {name}", agents: "{count} agents" },
});

test("a text fills its placeholders", () => {
  expect(format("Hello, {name}", { name: "Ana" })).toBe("Hello, Ana");
  expect(format("{count} agents", { count: 3 })).toBe("3 agents");
  expect(format("Hello, {name}", {})).toBe("Hello, {name}");
});

test("placeholders are listed once each, sorted", () => {
  expect(placeholders("{b} and {a} and {b}")).toEqual(["a", "b"]);
});

test("translate picks the language", () => {
  expect(translate(messages, "es", "hello", { name: "Ana" })).toBe("Hola, Ana");
  expect(translate(messages, "ca", "agents", { count: 2 })).toBe("2 agents");
});

test("the device language wins when no choice is stored", () => {
  expect(pickLanguage(["ca-ES", "es-ES"], null)).toBe("ca");
  expect(pickLanguage(["es-419"], null)).toBe("es");
  expect(pickLanguage(["fr-FR", "es"], null)).toBe("es");
});

test("an unknown device language falls back to English", () => {
  expect(pickLanguage(["fr-FR", "de"], null)).toBe("en");
  expect(pickLanguage([], null)).toBe("en");
});

test("a stored choice wins over the device, and a broken one is ignored", () => {
  expect(pickLanguage(["ca-ES"], "en")).toBe("en");
  expect(pickLanguage(["ca-ES"], "xx")).toBe("ca");
});
