import { expect, test } from "bun:test";
import { plan } from "../../../scripts/lib/capture-plan.ts";

test("each screen is taken at phone and desktop width, light and dark", () => {
  expect(plan(["home"], []).map((shot) => shot.file)).toEqual([
    "home-phone-light.png",
    "home-phone-dark.png",
    "home-desktop-light.png",
    "home-desktop-dark.png",
  ]);
});

test("--only keeps the named screens", () => {
  expect(new Set(plan(["home", "kit"], ["kit"]).map((shot) => shot.screen))).toEqual(new Set(["kit"]));
});
