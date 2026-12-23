import { expect, test } from "bun:test";
import type { Profile, ProfilesView } from "../../../../../src/shared/profiles.ts";
import { addressOf, doorOf } from "../../../../../src/web/features/profiles/places.ts";

const profile = (id: string, hasPassword: boolean): Profile => ({
  id,
  name: id,
  color: "blue",
  port: 7460,
  hasPassword,
  open: true,
});
const view = (hasPassword: boolean, several = true): ProfilesView => ({
  current: profile("Luis", hasPassword),
  others: several ? [profile("Ana", false)] : [],
  several,
});

test("the start of Agent Hub asks who is there, and then for the password, each time", () => {
  expect(doorOf("/who", false, view(true))).toBe("who");
  expect(doorOf("/who", true, view(true))).toBe("who");
  // The person typed the password before in this browser, but someone else may come in now.
  expect(doorOf("/enter", false, view(true))).toBe("password");
  expect(doorOf("/enter", false, view(false))).toBe("open");
});

test("a page of the app asks only while the profile is locked", () => {
  expect(doorOf("/agents/a1", false, view(true))).toBe("open");
  expect(doorOf("/agents/a1", true, view(true))).toBe("password");
});

test("alone, the page that asks who is there leads on", () => {
  expect(doorOf("/who", false, view(false, false))).toBe("open");
  expect(doorOf("/who", false, view(true, false))).toBe("password");
});

test("each profile has the same name in its address, and its own port", () => {
  expect(addressOf({ port: 7461 }, "/enter", { protocol: "http:", hostname: "localhost" })).toBe(
    "http://localhost:7461/enter",
  );
});
