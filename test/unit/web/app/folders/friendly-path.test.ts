import { expect, test } from "bun:test";
import type { FolderPlace } from "../../../../../src/shared/folders.ts";
import { friendlyPath } from "../../../../../src/web/app/folders/friendly-path.ts";

const names = { home: "Inicio", documents: "Documentos", desktop: "Escritorio", downloads: "Descargas" };
const windows: readonly FolderPlace[] = [
  { kind: "home", path: "C:\\Users\\Ana", name: "" },
  { kind: "documents", path: "C:\\Users\\Ana\\OneDrive\\Documents", name: "" },
  { kind: "drive", path: "C:\\", name: "C:" },
  { kind: "drive", path: "E:\\", name: "E:" },
];
const linux: readonly FolderPlace[] = [
  { kind: "home", path: "/home/ana", name: "" },
  { kind: "documents", path: "/home/ana/Documents", name: "" },
  { kind: "drive", path: "/media/ana/USB", name: "USB" },
];

test("a folder starts at the nearest folder that the person knows", () => {
  const at = "c:\\users\\ana\\OneDrive\\Documents\\Agents\\Class helper";
  expect(friendlyPath(at, windows, names)).toEqual(["Documentos", "Agents", "Class helper"]);
  expect(friendlyPath("E:\\Copies\\", windows, names)).toEqual(["E:", "Copies"]);
  expect(friendlyPath("E:\\", windows, names)).toEqual(["E:"]);
  expect(friendlyPath("/home/ana/Music", linux, names)).toEqual(["Inicio", "Music"]);
  expect(friendlyPath("/home/ana", linux, names)).toEqual(["Inicio"]);
  expect(friendlyPath("/media/ana/USB/Copies", linux, names)).toEqual(["USB", "Copies"]);
});

test("a name that only starts the same is another folder", () => {
  expect(friendlyPath("/home/ana/Documents old", linux, names)).toEqual(["Inicio", "Documents old"]);
  expect(friendlyPath("/home/ana/documents", linux, names)).toEqual(["Inicio", "documents"]);
});

test("a folder outside all of them shows each part", () => {
  expect(friendlyPath("/srv/shared/agents", linux, names)).toEqual(["srv", "shared", "agents"]);
  expect(friendlyPath("\\\\server\\school\\agents", windows, names)).toEqual(["server", "school", "agents"]);
});
