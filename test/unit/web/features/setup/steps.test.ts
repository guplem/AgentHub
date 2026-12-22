import { expect, test } from "bun:test";
import { safeStep } from "../../../../../src/web/features/setup/safe-step.ts";
import { firstWait, sceneOf, scenes } from "../../../../../src/web/features/setup/scenes.ts";

test("the examples take turns, and start again after the last one", () => {
  expect(scenes.map((_, turn) => sceneOf(turn).id)).toEqual(["class", "recipes", "invoices"]);
  expect(sceneOf(scenes.length).id).toBe("class");
  // The welcome screen has just shown the first one.
  expect(sceneOf(firstWait).id).not.toBe(sceneOf(0).id);
});

test("the safe place is one question at a time, and GitHub comes after the folder", () => {
  const start = { asking: true, seen: false, github: true, joining: false, picked: false, broken: false };
  expect(safeStep(start)).toBe("place");
  const picked = { ...start, asking: false, picked: true };
  expect(safeStep(picked)).toBe("news");
  expect(safeStep({ ...picked, broken: true })).toBe("problem");
  expect(safeStep({ ...picked, seen: true })).toBe("github");
  // A place that asks to sign in to GitHub again gets the screen with the code.
  expect(safeStep({ ...picked, broken: true, joining: true })).toBe("github");
  // Once GitHub is there, it says that the backups run.
  expect(safeStep({ ...picked, seen: true, github: false })).toBe("news");
  // The folder is left for later: GitHub is still a question.
  expect(safeStep({ ...start, asking: false, seen: true })).toBe("github");
  // A folder that is no backup place says so.
  expect(safeStep({ ...start, asking: false })).toBe("home");
});
