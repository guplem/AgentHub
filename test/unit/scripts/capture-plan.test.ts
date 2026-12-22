import { expect, test } from "bun:test";
import { plan } from "../../../scripts/lib/capture-plan.ts";

test("each screen is taken at phone, laptop and desktop width, light and dark", () => {
  expect(plan(["home"]).map((shot) => shot.file)).toEqual([
    "home-phone-light.png",
    "home-phone-dark.png",
    "home-laptop-light.png",
    "home-laptop-dark.png",
    "home-desktop-light.png",
    "home-desktop-dark.png",
  ]);
});

test("--only keeps the named screens", () => {
  expect(new Set(plan(["home", "kit"], { only: ["kit"] }).map((shot) => shot.screen))).toEqual(
    new Set(["kit"]),
  );
});

test("--size and --theme keep one picture of each screen", () => {
  expect(plan(["home", "kit"], { viewport: "phone", scheme: "dark" }).map((shot) => shot.file)).toEqual([
    "home-phone-dark.png",
    "kit-phone-dark.png",
  ]);
});
