import { defineMessages } from "../../app/i18n/index.ts";

// The picker of the intelligence. It names no model: each AI has its own, and they change often.
export const levelMessages = defineMessages({
  en: {
    level: "Intelligence",
    basic: "Basic",
    basicText: "Faster, and uses less. To translate, rewrite or check a sentence.",
    normal: "Normal",
    normalText: "For every day: to prepare activities or correct exercises.",
    maximum: "Maximum",
    maximumText: "Slower, and uses much more. For hard problems and big plans.",
  },
  es: {
    level: "Inteligencia",
    basic: "Básica",
    basicText: "Más rápida y gasta menos. Para traducir, reescribir o revisar una frase.",
    normal: "Normal",
    normalText: "Para el día a día: preparar actividades o corregir ejercicios.",
    maximum: "Máxima",
    maximumText: "Más lenta y gasta mucho más. Para problemas difíciles y planes grandes.",
  },
  ca: {
    level: "Intel·ligència",
    basic: "Bàsica",
    basicText: "Més ràpida i gasta menys. Per traduir, reescriure o revisar una frase.",
    normal: "Normal",
    normalText: "Per al dia a dia: preparar activitats o corregir exercicis.",
    maximum: "Màxima",
    maximumText: "Més lenta i gasta molt més. Per a problemes difícils i plans grans.",
  },
});
