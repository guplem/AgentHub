import { expect, test } from "bun:test";
import {
  findTailscale,
  parseStatus,
  realTailscale,
  serveCommand,
  tailnetAddress,
} from "../../../../../src/server/features/remote/tailscale.ts";
import { CommandMissingError, type RunCommand } from "../../../../../src/server/platform/command.ts";

const running = {
  BackendState: "Running",
  Self: { DNSName: "home-pc.tail1234.ts.net.", UserID: 7 },
  User: { "7": { LoginName: "person@example.com" } },
  CertDomains: ["home-pc.tail1234.ts.net"],
};

test("on a Mac, the program is inside the app, from the App Store or from the website", async () => {
  const app = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
  const find = (there: string): string =>
    findTailscale({ platform: "darwin", env: {}, exists: (path) => path === there, which: () => null });
  expect(find(app)).toBe(app);
  expect(find("/usr/local/bin/tailscale")).toBe("/usr/local/bin/tailscale");
  expect(find("none")).toBe("tailscale");
  // Without this, the app opens its window.
  const seen: (string | undefined)[] = [];
  const run: RunCommand = (_argv, options) => {
    seen.push(options.env?.["TAILSCALE_BE_CLI"]);
    return Promise.resolve({ exitCode: 0, stdout: JSON.stringify(running), stderr: "" });
  };
  const client = realTailscale(run, () => app, "darwin");
  await client.read();
  await client.serve(7460);
  await client.signIn();
  expect(seen).toEqual(["1", "1", "1"]);
});

test("each Tailscale state is read from its status", () => {
  expect(parseStatus(JSON.stringify(running))).toEqual({
    kind: "running",
    facts: { hostName: "home-pc.tail1234.ts.net", ownerLogin: "person@example.com", httpsEnabled: true },
  });
  expect(parseStatus(JSON.stringify({ ...running, CertDomains: null }))).toMatchObject({
    facts: { httpsEnabled: false },
  });
  expect(parseStatus(JSON.stringify({ BackendState: "Stopped" })).kind).toBe("stopped");
  expect(parseStatus(JSON.stringify({ BackendState: "Starting" })).kind).toBe("stopped");
  expect(parseStatus("not json").kind).toBe("stopped");
  expect(parseStatus("null").kind).toBe("stopped");
});

test("only Tailscale's own sign-in page is offered", () => {
  const login = (url: string): unknown =>
    parseStatus(JSON.stringify({ BackendState: "NeedsLogin", AuthURL: url }));
  expect(login("https://login.tailscale.com/a/abc")).toEqual({
    kind: "needs_login",
    loginUrl: "https://login.tailscale.com/a/abc",
  });
  expect(login("https://evil.example/a/abc")).toEqual({ kind: "needs_login", loginUrl: null });
  expect(login("https://login.tailscale.com/a/abc https://evil.example")).toEqual({
    kind: "needs_login",
    loginUrl: null,
  });
});

test("the app is published in HTTP mode, inside the tailnet only", () => {
  const command = serveCommand("tailscale", 7460);
  expect(command).toEqual(["tailscale", "serve", "--bg", "--https=7460", "http://127.0.0.1:7460"]);
  expect(command.join(" ")).not.toMatch(/funnel|--tcp|tls-terminated/);
  expect(tailnetAddress("home-pc.tail1234.ts.net", 7460)).toBe("https://home-pc.tail1234.ts.net:7460");
  expect(tailnetAddress("home-pc.tail1234.ts.net", 443)).toBe("https://home-pc.tail1234.ts.net");
});

test("the program is found on the PATH, then where the Windows installer puts it", () => {
  const base = { env: { ProgramFiles: "C:\\Program Files" }, exists: () => true };
  expect(findTailscale({ ...base, platform: "win32", which: () => "C:\\bin\\tailscale.exe" })).toBe(
    "C:\\bin\\tailscale.exe",
  );
  expect(findTailscale({ ...base, platform: "win32", which: () => null })).toBe(
    "C:\\Program Files\\Tailscale\\tailscale.exe",
  );
  expect(findTailscale({ ...base, platform: "linux", which: () => null })).toBe("tailscale");
});

test("the real client reads a missing program as not installed, and finds the HTTPS page", async () => {
  const missing: RunCommand = () => Promise.reject(new CommandMissingError("tailscale"));
  expect(await realTailscale(missing, () => "tailscale").read()).toEqual({ kind: "missing" });
  const needsHttps: RunCommand = () =>
    Promise.resolve({
      exitCode: 1,
      stdout: "",
      stderr: "Visit https://login.tailscale.com/f/serve?node=x to enable",
    });
  expect(await realTailscale(needsHttps, () => "tailscale").serve(7460)).toEqual({
    ok: false,
    link: "https://login.tailscale.com/f/serve?node=x",
    problem: null,
    hint: null,
  });
  const denied: RunCommand = () =>
    Promise.resolve({
      exitCode: 1,
      stdout: "",
      stderr: "Access denied: serve config denied. Use --operator",
    });
  expect(await realTailscale(denied, () => "tailscale", "linux").serve(7460)).toMatchObject({
    ok: false,
    hint: "operator",
  });
  expect(await realTailscale(denied, () => "tailscale", "linux").signIn()).toMatchObject({
    link: null,
    hint: "operator",
  });
  // On Windows and macOS there is no operator: another account of the computer holds Tailscale.
  expect(await realTailscale(denied, () => "tailscale", "win32").serve(7460)).toMatchObject({
    hint: "account",
  });
  const vanished: RunCommand = () => Promise.reject(new CommandMissingError("tailscale"));
  expect((await realTailscale(vanished, () => "tailscale").serve(7460)).ok).toBe(false);
  const calls: string[][] = [];
  const ok: RunCommand = (argv) => {
    calls.push([...argv]);
    return Promise.resolve({ exitCode: 0, stdout: "", stderr: "" });
  };
  expect((await realTailscale(ok, () => "ts").serve(7460)).ok).toBe(true);
  expect(calls[0]).toEqual(serveCommand("ts", 7460));
});
