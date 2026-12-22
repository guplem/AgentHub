// The letters of the code that a new device shows.
export const codeLength = 4;

// What the person typed or pasted, as the code: large letters and digits, with no spaces or marks.
export const cleanCode = (typed: string): string =>
  typed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, codeLength);

// A part of the field: where it starts and where it ends.
export type Mark = readonly [from: number, to: number];

// The letter in one box, so the next key replaces it. After the last letter it is only the cursor.
export function markAt(code: string, box: number): Mark {
  const from = Math.max(0, Math.min(box, code.length));
  return [from, Math.min(from + 1, code.length)];
}

// Where the field goes on after a key or a paste. A whole code has no room for one more letter, so the
// next key replaces the next one. After a delete, the next key fills the gap.
export const markAfter = (code: string, cursor: number): Mark =>
  code.length === codeLength ? markAt(code, cursor) : [cursor, cursor];
