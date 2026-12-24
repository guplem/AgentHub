import type { Screen } from "../screen.ts";

const topics = ["agent", "folder", "good", "phone", "backups", "red", "ai", "level", "privacy"];

export const screens: readonly Screen[] = [
  { name: "help", path: "/help" },
  ...topics.map((topic) => ({ name: `help-${topic}`, path: `/help/${topic}`, fullPage: true })),
];
