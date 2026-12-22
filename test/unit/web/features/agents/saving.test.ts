import { expect, test } from "bun:test";
import { nameAfter, nameToSave } from "../../../../../src/web/features/agents/saving.ts";

test("a name saves only when it says something new", () => {
  expect(nameToSave("  Class \n 4B ", "Class")).toBe("Class 4B");
  expect(nameToSave("Class ", "Class")).toBeNull();
  expect(nameToSave("  ", "Class")).toBeNull();
});

test("a saved name never takes away what the person types meanwhile", () => {
  // The answer to "Class" arrives while the person goes on.
  expect(nameAfter("Class 4", "Old", "Class")).toBe("Class 4");
  expect(nameAfter("Class ", "Old", "Class")).toBe("Class ");
  expect(nameAfter("", "Old", "Class")).toBe("");
  // Nobody types here: the name from another device shows.
  expect(nameAfter("Old", "Old", "Class")).toBe("Class");
});
