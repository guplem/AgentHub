import { describe, expect, test } from "bun:test";
import { selectKey } from "../../../../../src/web/app/ui/select-keys.ts";

const labels = ["English", "Español", "Català"];
const closed = { open: false, active: 1, labels };
const open = { open: true, active: 1, labels };

describe("the keys of a list", () => {
  test.each(["ArrowDown", "ArrowUp", "Enter", " "])("%p opens it at the chosen one", (key) => {
    expect(selectKey(key, closed)).toEqual({ do: "open", active: 1 });
  });

  test("the arrows, Home and End move, and stop at the ends", () => {
    expect(selectKey("ArrowDown", open)).toEqual({ do: "move", active: 2 });
    expect(selectKey("ArrowDown", { ...open, active: 2 })).toEqual({ do: "move", active: 2 });
    expect(selectKey("ArrowUp", { ...open, active: 0 })).toEqual({ do: "move", active: 0 });
    expect(selectKey("Home", open)).toEqual({ do: "move", active: 0 });
    expect(selectKey("End", open)).toEqual({ do: "move", active: 2 });
  });

  test("Enter and Space pick, and Escape closes with no change", () => {
    expect(selectKey("Enter", open)).toEqual({ do: "pick", active: 1 });
    expect(selectKey(" ", open)).toEqual({ do: "pick", active: 1 });
    expect(selectKey("Escape", open)).toEqual({ do: "close" });
  });

  test("a letter goes to the next one that starts with it, with no regard for accents", () => {
    expect(selectKey("c", open)).toEqual({ do: "move", active: 2 });
    expect(selectKey("e", open)).toEqual({ do: "move", active: 0 });
    expect(selectKey("E", { ...open, active: 0 })).toEqual({ do: "move", active: 1 });
    expect(selectKey("c", closed)).toEqual({ do: "open", active: 2 });
    expect(selectKey("a", { ...open, labels: ["Uno", "Árbol"] })).toEqual({ do: "move", active: 1 });
  });

  test("any other key stays with the page", () => {
    for (const key of ["Tab", "Shift", "F5", "z"]) expect(selectKey(key, open)).toBeNull();
    for (const key of ["Escape", "Home", "Tab"]) expect(selectKey(key, closed)).toBeNull();
  });
});
