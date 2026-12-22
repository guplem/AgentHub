// The name of a chat, from its first message. Simple rules and no AI: a name from an AI would use up
// the person's plan, or cost money, for each new chat.
import type { ChatMessage } from "../../../shared/chats.ts";

const maxTitle = 48;
// A cut at a space never leaves less than this.
const minTitle = 20;

const greeting =
  /^(?:hi|hello|hey|good (?:morning|afternoon|evening)|hola|buenas(?: (?:tardes|noches))?|buenos d[ií]as|bon dia|bona (?:tarda|nit)|ei)(?: there| again| otra vez| de nuevo)?(?=$|[\s,.!])[\s,.!]*/i;
// What a person puts before the thing they want. What follows stands on its own.
const politeness = [
  /^(?:please|por favor|si us plau|sisplau)\b[\s,]*/i,
  /^(?:can|could|would) you (?:please )?/i,
  /^(?:i (?:want|need|would like)|i'd like) you to (?:please )?/i,
  /^(?:me |em )?(?:puedes|podr[ií]as|pots|podries) (?:por favor |si us plau )?/i,
];

const tidy = (line: string): string =>
  line
    // The marks of Markdown at the start: a heading, a list, a quote.
    .replace(/^(?:#{1,6}|[-*>]|\d+[.)])\s+/, "")
    .replace(/[*_`]{1,3}(\S(?:.*?\S)?)[*_`]{1,3}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

function withoutPoliteness(line: string): string {
  let rest = line.replace(greeting, "");
  for (let before = ""; before !== rest;) {
    before = rest;
    const bare = rest.replace(/^[¿¡]\s*/, "");
    for (const start of politeness) {
      const after = bare.replace(start, "");
      if (after !== bare) {
        rest = after;
        break;
      }
    }
  }
  return rest;
}

// The first sentence, when it says enough.
function firstSentence(line: string): string {
  const end = /[.!?…](?=\s)/.exec(line);
  if (end === null || end.index + 1 < 12) return line;
  return line.slice(0, end.index + 1);
}

function short(line: string): string {
  if (line.length <= maxTitle) return line;
  const cut = line.slice(0, maxTitle);
  const space = cut.lastIndexOf(" ");
  // Never half of an emoji.
  return `${cut
    .slice(0, space > minTitle ? space : maxTitle)
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/[\s,;:.–-]+$/, "")}…`;
}

function nameOf(line: string): string {
  const wish = withoutPoliteness(line);
  const asked = wish !== line.replace(greeting, "");
  // "Can you make a test?" is a wish: without its first words, it is no question any more.
  const said = firstSentence(wish).replace(asked ? /[\s.,;:?!]+$/ : /[\s.,;:]+$/, "");
  const name = said === "" ? line : said;
  return short(name.charAt(0).toUpperCase() + name.slice(1));
}

// True for a name that says nothing, such as "Hola": the next message gives a better one.
export const isGreeting = (title: string): boolean => title !== "" && title.replace(greeting, "") === "";

export function titleOf(message: ChatMessage): string {
  const lines = message.text
    .split("\n")
    .map(tidy)
    .filter((line) => line !== "");
  // A greeting on a line of its own.
  const line = lines.find((each) => !isGreeting(each)) ?? lines[0];
  if (line !== undefined) return nameOf(line);
  if (message.skill !== null) return skillTitle(message.skill.name);
  return message.files[0]?.split("/").at(-1) ?? "";
}

// "create-exercise" reads as "Create exercise".
function skillTitle(name: string): string {
  const words = name.replace(/[-_]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
