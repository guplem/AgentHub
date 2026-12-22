// The letters of the code that a new device shows.
export const codeLength = 4;

// What the person typed or pasted, as the code: large letters and digits, with no spaces or marks.
export const cleanCode = (typed: string): string =>
  typed
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, codeLength);
