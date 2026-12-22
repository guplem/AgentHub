// Plays a program's terminal output on a grid of character cells, as a person would see it. Some
// programs, such as `claude`, redraw only the cells that changed, so a line is whole only on the
// grid. Adapted from Eva (guplem/eva, MIT).

/** The output as a person sees it on the screen, and the targets of its terminal links. */
export interface Screen {
  /** All the lines on the screen. */
  readonly text: string;
  /** The lines above the cursor: claude drew them and moved on, so none of them is half drawn. */
  readonly drawn: string;
  /** The lines that the new output wrote, from the top. */
  readonly fresh: readonly string[];
  readonly links: readonly string[];
}

const escapeCharacter = "\u001b";
const bellCharacter = "\u0007";

/**
 * Plays the output on a grid of character cells. claude 2.1 redraws only the cells that changed,
 * and jumps over a cell that already holds the right character. So a line, such as the token, is
 * whole only on the grid, never in the output text. The output from index `from` on is new.
 * A terminal link (OSC 8) keeps its whole target, even where the screen breaks a long address.
 */
export function screenOf(output: string, from: number): Screen {
  const rows: string[][] = [];
  const fresh = new Set<number>();
  const links: string[] = [];
  let row = 0;
  let column = 0;
  const cells = (): string[] => {
    while (rows.length <= row) rows.push([]);
    return rows[row] ?? [];
  };
  let index = 0;
  while (index < output.length) {
    const character = output.charAt(index);
    if (character === escapeCharacter && output.charAt(index + 1) === "]") {
      // An operating system command ends with a bell, or with ESC and a backslash.
      let end = index + 2;
      while (
        end < output.length &&
        output.charAt(end) !== bellCharacter &&
        output.charAt(end) !== escapeCharacter
      )
        end++;
      const body = output.slice(index + 2, end);
      if (body.startsWith("8;")) {
        const target = body.slice(body.indexOf(";", 2) + 1);
        // A link that the output cut has no end yet, so its target is not whole.
        if (target !== "" && end < output.length) links.push(target);
      }
      index = output.charAt(end) === escapeCharacter ? end + 2 : end + 1;
    } else if (character === escapeCharacter && output.charAt(index + 1) === "[") {
      // A control sequence ends with one character from @ to ~.
      let end = index + 2;
      while (end < output.length && !/[@-~]/.test(output.charAt(end))) end++;
      const parameter = output.slice(index + 2, end);
      const count = Math.max(1, Number.parseInt(parameter, 10) || 1);
      const line = cells();
      switch (output.charAt(end)) {
        case "A":
          row = Math.max(0, row - count);
          break;
        case "B":
          row += count;
          break;
        case "C":
          column += count;
          break;
        case "D":
          column = Math.max(0, column - count);
          break;
        case "G":
          column = count - 1;
          break;
        case "H":
        case "f": {
          // The Windows terminal (ConPTY) moves to a row and column instead of a line break.
          const [top, left] = parameter.split(";").map((part) => Math.max(1, Number.parseInt(part, 10) || 1));
          row = (top ?? 1) - 1;
          column = (left ?? 1) - 1;
          break;
        }
        case "J":
          // Erase in display: 2 or 3 the whole screen, else from the cursor to the end.
          if (parameter === "2" || parameter === "3") rows.length = 0;
          else if (parameter === "" || parameter === "0") {
            rows.length = Math.min(rows.length, row + 1);
            line.length = Math.min(line.length, column);
          }
          break;
        case "K":
          // Erase in line: 0 or none to the end, 1 from the start, 2 the whole line.
          if (parameter === "2") line.length = 0;
          else if (parameter === "1") line.fill(" ", 0, column + 1);
          else line.length = Math.min(line.length, column);
          break;
      }
      index = end + 1;
    } else if (character === escapeCharacter) {
      // A character set choice, such as ESC ( B, has one more character than other short codes.
      index += "()".includes(output.charAt(index + 1)) ? 3 : 2;
    } else {
      if (character === "\r") column = 0;
      else if (character === "\n") row++;
      else if (character >= " ") {
        const line = cells();
        while (line.length < column) line.push(" ");
        line[column] = character;
        column++;
        if (index >= from) fresh.add(row);
      }
      index++;
    }
  }
  const lines = rows.map((line) => line.join(""));
  return {
    text: lines.join("\n"),
    drawn: lines
      .slice(0, row)
      .map((line) => `${line}\n`)
      .join(""),
    fresh: lines.filter((_line, number) => fresh.has(number)),
    links,
  };
}
