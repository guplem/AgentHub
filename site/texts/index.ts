import { defineMessages } from "../../src/web/app/i18n/define.ts";
import { examples as examplesCa } from "./ca/examples.ts";
import { facts as factsCa } from "./ca/facts.ts";
import { install as installCa } from "./ca/install.ts";
import { story as storyCa } from "./ca/story.ts";
import { examples } from "./en/examples.ts";
import { facts } from "./en/facts.ts";
import { install } from "./en/install.ts";
import { story } from "./en/story.ts";
import { examples as examplesEs } from "./es/examples.ts";
import { facts as factsEs } from "./es/facts.ts";
import { install as installEs } from "./es/install.ts";
import { story as storyEs } from "./es/story.ts";

// Every text of the site. TypeScript refuses a language that misses a key.
export const texts = defineMessages({
  en: { ...story, ...examples, ...facts, ...install },
  es: { ...storyEs, ...examplesEs, ...factsEs, ...installEs },
  ca: { ...storyCa, ...examplesCa, ...factsCa, ...installCa },
});

export type TextKey = keyof typeof texts.en;
