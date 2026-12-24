import { expect, test } from "bun:test";
import { commandStaysInside, decideApproval, isInside } from "../../../../src/server/engine/permissions.ts";

test("a path inside the folder, or the folder itself, is inside", () => {
  expect(isInside("/home/ana/agents/class", "/home/ana/agents/class", "linux")).toBe(true);
  expect(isInside("/home/ana/agents/class", "memory/notes.md", "linux")).toBe(true);
  expect(isInside("/home/ana/agents/class", "/home/ana/agents/class/exports/a.pdf", "linux")).toBe(true);
});

test("a path that climbs out, or a sibling with the same start, is outside", () => {
  expect(isInside("/home/ana/agents/class", "../gym/notes.md", "linux")).toBe(false);
  expect(isInside("/home/ana/agents/class", "/home/ana/agents/classic/x", "linux")).toBe(false);
  expect(isInside("/home/ana/agents/class", "/etc/passwd", "linux")).toBe(false);
});

test("a file whose name starts with two dots stays inside", () => {
  expect(isInside("/home/ana/agents/class", "..notes", "linux")).toBe(true);
});

test("Windows ignores case and takes either slash", () => {
  expect(isInside("C:\\Users\\Ana\\Agents\\Class", "c:/users/ana/agents/class/memory/a.md", "win32")).toBe(
    true,
  );
  expect(isInside("C:\\Users\\Ana\\Agents\\Class", "D:\\Class\\a.md", "win32")).toBe(false);
});

test("a Mac ignores case and the Unicode form of a name", () => {
  expect(isInside("/Users/ana/Agents/Caf\u00e9", "/users/ana/agents/cafe\u0301/a.md", "darwin")).toBe(true);
  expect(isInside("/Users/ana/Agents/Class", "/Users/ana/Agents/Classic/a.md", "darwin")).toBe(false);
  expect(isInside("/home/ana/Class", "/home/ana/class/a.md", "linux")).toBe(false);
});

test("a command with no outside path stays inside", () => {
  expect(commandStaysInside("/a/agent", "ls -la memory && cat notes.md", "linux")).toBe(true);
  expect(commandStaysInside("/a/agent", "python3 skills/report/make.py /a/agent/exports", "linux")).toBe(
    true,
  );
});

test("a command that names an outside path, the home folder or climbs out does not", () => {
  expect(commandStaysInside("/a/agent", "cat /etc/hosts", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "cp notes.md ~/Desktop", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "rm -rf ../other", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", 'type "C:\\Windows\\win.ini"', "win32")).toBe(false);
});

test("Windows flags such as /s are not paths", () => {
  expect(commandStaysInside("C:\\agent", "dir /s /b", "win32")).toBe(true);
});

test("full trust and a remembered kind allow; anything else asks", () => {
  expect(decideApproval({ fullTrust: true }, [], "run-command")).toBe("allow");
  expect(decideApproval({ fullTrust: false }, ["write-outside"], "write-outside")).toBe("allow");
  expect(decideApproval({ fullTrust: false }, ["write-outside"], "network")).toBe("ask");
});

test("the root folder, operators and home variables are outside", () => {
  expect(commandStaysInside("/a/agent", "rm -rf /", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "echo x >/etc/hosts", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "cat a;cat /etc/passwd", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "ls $HOME/x", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "ls ${HOME}/x", "linux")).toBe(false);
  expect(commandStaysInside("C:\\agent", "dir %USERPROFILE%\\Desktop", "win32")).toBe(false);
  expect(commandStaysInside("/a/agent", "tool --out=/tmp/x", "linux")).toBe(false);
  expect(commandStaysInside("/a/agent", "cat memory/../../x", "linux")).toBe(false);
});

test("a quoted path with spaces inside the folder stays inside", () => {
  const folder = "C:\\Users\\Ann\\My Agent";
  expect(commandStaysInside(folder, 'type "C:\\Users\\Ann\\My Agent\\notes.txt"', "win32")).toBe(true);
});

test("a home path is never inside", () => {
  expect(isInside("/home/ana", "~/x", "linux")).toBe(false);
});

test("a variable of the system that names a folder of the person is outside, in every shell", () => {
  for (const command of [
    'rm -rf "$USERPROFILE/Documents/School"',
    'rm -rf "${APPDATA}/AgentHub"',
    'del /q "%APPDATA%\\x\\a.txt"',
    "del %LOCALAPPDATA%\\x",
    "Remove-Item -Recurse $env:OneDrive\\Documents",
    "Remove-Item ${env:USERPROFILE}\\Documents",
    "rd %HOMEDRIVE%%HOMEPATH%\\x",
    "ls $env:HOME",
    "tool --out=%OneDriveConsumer%\\x",
  ])
    expect([command, commandStaysInside("C:\\agent", command, "win32")]).toEqual([command, false]);
  expect(commandStaysInside("/a/agent", 'rm -rf "$XDG_DOCUMENTS_DIR/x"', "linux")).toBe(false);
});

test("cd with no folder goes home, so what follows is outside", () => {
  for (const command of ["cd && rm -rf Documents", "cd; rm -rf Documents", "ls; cd", "(cd ; ls)"])
    expect([command, commandStaysInside("/a/agent", command, "linux")]).toEqual([command, false]);
});

test("the own variables of a command, and cd to a folder of the agent, do not ask", () => {
  for (const command of [
    'for f in *.md; do cat "$f"; done',
    "cd memory && ls",
    "echo $HOMEWORK",
    'grep "cd" notes.md',
    'grep -E "mp3|cd|dvd" list.txt',
    "sed 's|cd|CD|g' a.txt",
    "echo 50% done",
  ])
    expect([command, commandStaysInside("/a/agent", command, "linux")]).toEqual([command, true]);
});
