// The name of a chat, from its first message. Simple rules and no AI: a name from an AI would use up
// the person's plan, or cost money, for each new chat. When a rule is not sure, the words stay.
import type { ChatMessage } from "../../../shared/chats.ts";

const maxTitle = 48;
// A cut at a space never leaves less than this.
const minTitle = 20;
// Only the start of a message can hold its name. The rules below never see a longer line.
const mostRead = 400;

const hello =
  "(?:hi|hello|hey|good (?:morning|afternoon|evening)|hola|buenas(?: (?:tardes|noches))?|buenos d[ií]as|bon dia|bona (?:tarda|nit)|ei)";
const infinitive = "(?=\\p{L}+(?:[aei]r|re|ur)(?:me|nos|te|l[aoe]s?|mel[ao]s?)?(?![\\p{L}]))";
// What a person puts before the thing they want. What follows stands on its own.
const politeness = [
  /^(?:please|por favor|si us plau|sisplau)(?=[\s,])[\s,]*/i,
  /^(?:can|could|would) you (?:please )?(?=\p{L})/iu,
  /^(?:i (?:want|need|would like)|i'd like) you to (?:please )?/i,
  new RegExp(
    `^(?:me |em )?(?:puedes|podr[ií]as|pots|podries) (?:por favor |si us plau )?${infinitive}`,
    "iu",
  ),
];
// "Hola,", "Good morning class!", "Hola ¿puedes…", and "Hi can you…". Not "Hey Jude lyrics".
const greeting = new RegExp(
  `^${hello}(?:(?: [\\p{L}]+){0,2}\\s*[,.!:]+\\s*|\\s+(?=¿|please|can you|could you|me pued|pued|podr|em po|pots )|$)`,
  "iu",
);
const introduction = /^(?:i am|i'm|my name is|soy|me llamo|s[oó]c|em dic) /i;
// A point after one of these ends no sentence.
const abbreviation =
  /(?:^|[\s(.])(?:\p{L}|mrs?|ms|dra?|sra?|st|n[uú]m|pp|ex|ej|vs|prof|dept|aprox|approx|p[àá]g|cap|tel|etc)$/iu;

const tidy = (line: string): string =>
  line
    // The marks of Markdown: a heading, a list or a quote at the start, and words in bold.
    .replace(/^(?:#{1,6}|[-*>]|\d+[.)])\s+/, "")
    .replace(/(^|\s)(\*\*|__|`)(\S[^*_`]*?)\2(?=$|[\s.,;:!?])/g, "$1$3")
    .replace(/\s+/g, " ")
    .trim();

function withoutPoliteness(line: string): string {
  let rest = line;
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

function sentencesOf(line: string): string[] {
  const found: string[] = [];
  let from = 0;
  for (const end of line.matchAll(/[.!?…]+(?=\s)/g)) {
    const sentence = line.slice(from, end.index);
    if (end[0].startsWith(".") && abbreviation.test(sentence)) continue;
    found.push(sentence + end[0]);
    from = end.index + end[0].length + 1;
  }
  return [...found, line.slice(from)].filter((sentence) => sentence.trim() !== "");
}

function short(line: string): string {
  if (line.length <= maxTitle) return line;
  const cut = line.slice(0, maxTitle);
  const space = cut.lastIndexOf(" ");
  return `${cut
    .slice(0, space > minTitle ? space : maxTitle)
    // Never half of an emoji.
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/[\s,;:.–-]+$/, "")}…`;
}

function nameOf(line: string): string {
  const told = line.replace(greeting, "");
  const sentences = sentencesOf(told);
  // "Soy profesora. Quiero un examen." is about the exam.
  const first = sentences.find((sentence) => !introduction.test(sentence)) ?? told;
  const wish = withoutPoliteness(first);
  // "Can you make a test?" is a wish: without its first words, it is no question any more.
  const said =
    wish === first
      ? first.replace(/[\s.,;:]+$/, "")
      : wish.replace(/[\s.,;:?!]+$/, "").replace(/[\s,]+(?:please|por favor|si us plau|sisplau)$/i, "");
  const name = said === "" ? line : said;
  // "¿cuándo…" gets its capital after the mark.
  return short(name.replace(/^[¿¡«"“‘'(\s]*\p{L}/u, (start) => start.toUpperCase()));
}

// True for a line that says nothing, such as "Hola 👋".
export const isGreeting = (line: string): boolean =>
  new RegExp(`^${hello}(?![\\p{L}])`, "iu").test(line) &&
  !/[\p{L}\p{N}]/u.test(
    line.replace(new RegExp(`^${hello}(?: there| again| otra vez| de nuevo)?`, "iu"), ""),
  );

export function titleOf(message: ChatMessage): string {
  const lines = message.text
    .slice(0, 10 * mostRead)
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("```"))
    .map((line) => tidy(line.trim().slice(0, mostRead)))
    .filter((line) => line !== "");
  // A greeting may stand on a line of its own.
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

// True when the next message should name the chat: it has no name yet, or only the greeting that it
// began with. A name that the person gave stays.
export function wantsTitle(title: string, first: ChatMessage | undefined): boolean {
  return title === "" || (first !== undefined && isGreeting(title) && title === titleOf(first));
}
