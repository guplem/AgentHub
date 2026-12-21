import type { Screen } from "../screen.ts";

export const screens: readonly Screen[] = [
  { name: "home", path: "/" },
  { name: "settings", path: "/settings" },
  { name: "not-found", path: "/nowhere" },
];
