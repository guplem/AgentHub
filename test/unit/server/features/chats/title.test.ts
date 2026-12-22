import { expect, test } from "bun:test";
import { isGreeting, titleOf, wantsTitle } from "../../../../../src/server/features/chats/title.ts";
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
  ["Buenos días,\n\n¿Me podrías corregir este examen, por favor?", "Corregir este examen"],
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
  ["Soy profesora de primaria. Quiero un examen de verbos.", "Quiero un examen de verbos"],
  ["Hola, soy profesora", "Soy profesora"],
  ["Exercises for Mr. J. Smith knee", "Exercises for Mr. J. Smith knee"],
  ["Corrige el ejercicio núm. 3 del libro", "Corrige el ejercicio núm. 3 del libro"],
  ["Calculate 3*4*5 step by step", "Calculate 3*4*5 step by step"],
  ["Read my_file_name.pdf", "Read my_file_name.pdf"],
  ["```\ncode\n```", "Code"],
  ["Pots de vidre: experiment", "Pots de vidre: experiment"],
  ["Pots ajudar-me amb la fitxa?", "Ajudar-me amb la fitxa"],
  ["Hey Jude lyrics", "Hey Jude lyrics"],
  ["Please-and-thank-you poster", "Please-and-thank-you poster"],
  ["Good morning class! Make a poster", "Make a poster"],
  ["Hi can you make a test", "Make a test"],
  ["Hola necesito un examen", "Hola necesito un examen"],
  ["Hello", "Hello"],
  ["por favor", "Por favor"],
  ["highlight the verbs", "Highlight the verbs"],
  ["¿cuándo es el examen?", "¿Cuándo es el examen?"],
  ["¡qué bien! una fiesta", "¡Qué bien!"],
  ["«don quijote» en clase", "«Don quijote» en clase"],
  ["¿què és això?", "¿Què és això?"],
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
  for (const each of ["Hola", "Hello!", "Hi there", "Bon dia", "Hola 👋"])
    expect(isGreeting(each)).toBe(true);
  for (const each of ["", "Hola mundo", "Hierarchy", "Rome"]) expect(isGreeting(each)).toBe(false);
});

test("a name that the person gave stays, also one that is a greeting", () => {
  expect(wantsTitle("", undefined)).toBe(true);
  expect(wantsTitle("Hola!", message("Hola!"))).toBe(true);
  expect(wantsTitle("Hello", message("Words for a lesson"))).toBe(false);
  expect(wantsTitle("Rome", message("Hola!"))).toBe(false);
});

test("a very long line is quick", () => {
  const start = performance.now();
  for (const each of [
    "a. ".repeat(60_000),
    "¿".repeat(200_000),
    "**a ".repeat(50_000),
    "hola ".repeat(40_000),
  ])
    titleOf(message(each));
  expect(performance.now() - start).toBeLessThan(1_000);
});
