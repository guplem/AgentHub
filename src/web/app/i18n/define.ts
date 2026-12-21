// The languages of every text a person reads. Keep them in step with `docs/product.md`.
export const languages = ["en", "es", "ca"] as const;
export type Language = (typeof languages)[number];

export type Catalogue<K extends string> = Readonly<Record<Language, Readonly<Record<K, string>>>>;
export type Values = Readonly<Record<string, string | number>>;

// Declares the texts of one area in the three languages. TypeScript refuses a Spanish or Catalan
// catalogue that misses a key of the English one, or that has a key the English one lacks.
// Write a placeholder as {name}, and give every language the same placeholders.
export function defineMessages<const E extends Record<string, string>>(catalogue: {
  readonly en: E;
  readonly es: { readonly [K in keyof E]: string };
  readonly ca: { readonly [K in keyof E]: string };
}): Catalogue<keyof E & string> {
  return catalogue;
}

export function format(text: string, values: Values = {}): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = values[name];
    return value === undefined ? whole : String(value);
  });
}

export function placeholders(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? ""))].sort();
}

export function translate<K extends string>(
  catalogue: Catalogue<K>,
  language: Language,
  key: K,
  values?: Values,
): string {
  return format(catalogue[language][key], values);
}

// A text named by its catalogue and key, for a place that is not a component, such as a feature's
// navigation label. A component shows it with `useText`.
export interface TextRef {
  readonly catalogue: Catalogue<string>;
  readonly key: string;
}

export function text<K extends string>(catalogue: Catalogue<K>, key: K): TextRef {
  return { catalogue: catalogue, key };
}
