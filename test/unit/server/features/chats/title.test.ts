import { expect, test } from "bun:test";
import { isGreeting, titleOf } from "../../../../../src/server/features/chats/title.ts";
import type { ChatMessage, ChatSkill } from "../../../../../src/shared/chats.ts";

const message = (text: string, files: string[] = [], skill: ChatSkill | null = null): ChatMessage => ({
  id: "m",
  text,
  files,
  skill,
  at: "",
});

const titles: [string, string][] = [
  ["\n  Make   an exercise\nabout Rome", "Make an exercise"],
  ["Hi! Can you please make a test about fractions?", "Make a test about fractions"],
  ["I would like you to plan my week. Three days, please.", "Plan my week"],
  ["Hola, ¿puedes hacer un ejercicio de fracciones?", "Hacer un ejercicio de fracciones"],
  ["Buenos días,\n\n¿Me podrías corregir este examen, por favor?", "Corregir este examen, por favor"],
  ["Bon dia! Em pots preparar la classe de dilluns?", "Preparar la classe de dilluns"],
  // A real question stays one.
  ["¿Cuándo es el examen?", "¿Cuándo es el examen?"],
  ["What is a fraction?", "What is a fraction?"],
  ["# Ideas for the trip", "Ideas for the trip"],
  ["- **Buy** paper", "Buy paper"],
  ["Help me finish setting you up. Ask me a few questions.", "Help me finish setting you up"],
  // Too short to stand on its own.
  ["Dr. Smith needs a letter", "Dr. Smith needs a letter"],
  [
    "Make me a long exercise about the Roman empire with many questions",
    "Make me a long exercise about the Roman empire…",
  ],
  ["Hello", "Hello"],
  ["por favor", "Por favor"],
  ["highlight the verbs", "Highlight the verbs"],
];
test.each(titles)("%p is called %p", (text, title) => {
  expect(titleOf(message(text))).toBe(title);
});

test("a message with no text takes the name of its skill or its file", () => {
  const skill = { name: "create-exercise", path: "skills/create-exercise/SKILL.md" };
  expect(titleOf(message("", [], skill))).toBe("Create exercise");
  expect(titleOf(message(" ", ["attachments/photo.png"]))).toBe("photo.png");
});

test("a very long word and an emoji are cut whole", () => {
  expect(titleOf(message("a".repeat(100)))).toBe(`A${"a".repeat(47)}…`);
  expect(titleOf(message(`${"a".repeat(47)}😀😀`))).toBe(`A${"a".repeat(46)}…`);
});

test("only a greeting is a greeting", () => {
  for (const each of ["Hola", "Hello!", "Hi there", "Bon dia"]) expect(isGreeting(each)).toBe(true);
  for (const each of ["", "Hola mundo", "Hierarchy", "Rome"]) expect(isGreeting(each)).toBe(false);
});
