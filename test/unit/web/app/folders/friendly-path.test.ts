import { expect, test } from "bun:test";
import type { FolderPlace } from "../../../../../src/shared/folders.ts";
import { friendlyPath, waySteps } from "../../../../../src/web/app/folders/friendly-path.ts";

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

test("each part of the way opens its folder", () => {
  expect(waySteps("C:\\Users\\Ana\\OneDrive\\Documents\\Agents\\Class", windows, names)).toEqual([
    { name: "Documentos", path: "C:\\Users\\Ana\\OneDrive\\Documents" },
    { name: "Agents", path: "C:\\Users\\Ana\\OneDrive\\Documents\\Agents" },
    { name: "Class", path: "C:\\Users\\Ana\\OneDrive\\Documents\\Agents\\Class" },
  ]);
  expect(waySteps("E:\\Copies", windows, names)).toEqual([
    { name: "E:", path: "E:\\" },
    { name: "Copies", path: "E:\\Copies" },
  ]);
  expect(waySteps("/srv/shared", linux, names)).toEqual([
    { name: "srv", path: "/srv" },
    { name: "shared", path: "/srv/shared" },
  ]);
  // A disk that was too slow to be among the places.
  expect(waySteps("Z:\\Copies", windows, names)).toEqual([
    { name: "Z:", path: "Z:\\" },
    { name: "Copies", path: "Z:\\Copies" },
  ]);
  // The name of another computer is no folder that can be listed.
  expect(waySteps("\\\\server\\school\\agents", windows, names)).toEqual([
    { name: "server", path: null },
    { name: "school", path: "\\\\server\\school" },
    { name: "agents", path: "\\\\server\\school\\agents" },
  ]);
});

test("a Mac sees no difference between capitals, and Linux does", () => {
  const mac: readonly FolderPlace[] = [{ kind: "documents", path: "/Users/ana/Documents", name: "" }];
  expect(friendlyPath("/users/ana/documents/Agents", mac, names)[0]).toBe("users");
  expect(friendlyPath("/Users/ana/documents/Agents", mac, names)).toEqual(["Documentos", "Agents"]);
  expect(friendlyPath("/home/ana/documents/Agents", linux, names)).toEqual(["Inicio", "documents", "Agents"]);
});
