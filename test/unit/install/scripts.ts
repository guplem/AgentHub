// What the tests of the install scripts share: their texts, a release on a local address, and a way
// to run them as a person does.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exitCodes } from "../../../src/server/platform/exit-codes.ts";
import {
  checksumsText,
  macosAssets,
  releaseAssets,
  sha256Hex,
} from "../../../src/server/platform/release-files.ts";

export const languages = ["en", "es", "ca"] as const;
export type Language = (typeof languages)[number];
export type Texts = Readonly<Record<Language, Readonly<Record<string, string>>>>;

const folder = join(import.meta.dir, "../../../install");
export const scriptPath = (name: string): string => join(folder, name);
const read = (name: string): string => readFileSync(scriptPath(name), "utf8");

export function powershellTexts(name: string): Texts {
  const part = (language: Language): Record<string, string> => {
    const block =
      new RegExp(`\\n    ${language} = @\\{\\n([\\s\\S]*?)\\n    \\}`).exec(read(name))?.[1] ?? "";
    return Object.fromEntries(
      [...block.matchAll(/^\s+(\w+) = (['"])(.*)\2$/gm)].map(([, key, , text]) => [
        key!,
        text!
          .replace(/\\u([0-9a-f]{4})/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
          .replaceAll("\\n", "\n"),
      ]),
    );
  };
  return { en: part("en"), es: part("es"), ca: part("ca") };
}

export function shellTexts(name: string): Texts {
  const texts: Record<Language, Record<string, string>> = { en: {}, es: {}, ca: {} };
  for (const [, language, key, , text] of read(name).matchAll(
    /^\s+(en|es|ca)\.(\w+)\) msg=(['"])(.*)\3 ;;$/gm,
  ))
    texts[language as Language][key!] = text!.replaceAll("\\n", "\n");
  return texts;
}

export type Mode = "ok" | "cut" | "damaged" | "gone" | "slow" | "no-mac" | "sign-in-page" | Ending;
// A release that arrives well, and whose program ends `service install` in this way.
export type Ending = "not-saved" | "not-stopped" | "port-taken" | "second-try" | "second-not-saved";

// The exit code of the first `service install`, and of the next ones.
const endings: Readonly<Record<Ending, readonly [number, number]>> = {
  "not-saved": [exitCodes.notSaved, exitCodes.crash],
  "not-stopped": [exitCodes.notStopped, exitCodes.crash],
  "port-taken": [exitCodes.portTaken, exitCodes.crash],
  "second-try": [exitCodes.crash, exitCodes.clean],
  "second-not-saved": [exitCodes.crash, exitCodes.notSaved],
};

// `start` always works, as it does when an older Agent Hub still runs.
const program = ([first, next]: readonly [number, number]): string => `#!/bin/sh
echo "Agent Hub is running at http://127.0.0.1:7461"
if [ "$1" = "service" ]; then
  if [ -e "$0.tried" ]; then exit ${next}; fi
  : >"$0.tried"
  exit ${first}
fi
exit 0
`;

/** A release on a local address. The path picks how well it answers: `<address>/<mode>`. */
export async function serveRelease(): Promise<{
  readonly address: string;
  readonly stop: () => void;
  // The names of the files that a script asked for.
  readonly asked: () => readonly string[];
}> {
  const asked: string[] = [];
  const release = (mode: string): Uint8Array => {
    const file = new Uint8Array(3_000_000);
    file.set(new TextEncoder().encode(program(mode in endings ? endings[mode as Ending] : [0, 0])));
    return file;
  };
  const assets = [...releaseAssets, ...macosAssets];
  const sums = (hash: string, names: readonly string[] = assets): string =>
    checksumsText(
      "9.9.9",
      names.map((name) => ({ name, sha256: hash })),
    );
  // A plain socket, because a download that breaks off must still tell its whole length first.
  const server = createServer((socket) => {
    socket.on("error", () => undefined);
    socket.once("data", (request) => {
      const [, mode, name] = (/^GET (\S+)/.exec(request.toString())?.[1] ?? "").split("/");
      asked.push(name ?? "");
      const file = release(mode ?? "");
      const send = (status: string, body: Uint8Array, length = body.length): void => {
        socket.write(`HTTP/1.1 ${status}\r\nContent-Length: ${length}\r\nConnection: close\r\n\r\n`);
        // The slow one sends its part, and then stays silent.
        if (mode === "slow" && length > body.length) socket.write(body);
        else socket.end(body);
      };
      if (mode === "gone") send("404 Not Found", Buffer.from("Not found"));
      else if (mode === "sign-in-page") send("200 OK", Buffer.from("<html>Sign in to the Wi-Fi</html>"));
      else if (mode === "no-mac")
        if (name === "SHA256SUMS") send("200 OK", Buffer.from(sums(sha256Hex(file), releaseAssets)));
        else send("404 Not Found", Buffer.from("Not found"));
      else if (name === "SHA256SUMS")
        send("200 OK", Buffer.from(sums(mode === "damaged" ? "0".repeat(64) : sha256Hex(file))));
      else if (mode === "cut" || mode === "slow")
        send("200 OK", file.subarray(0, file.length / 2), file.length);
      else send("200 OK", file);
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => void server.close(),
    asked: () => asked,
  };
}

export interface Run {
  readonly code: number;
  readonly out: string;
  readonly home: string;
}

/** The environment of a person who has no Agent Hub yet, in a folder of its own. */
export function personEnvironment(from: string, language: Language): Record<string, string> {
  const home = mkdtempSync(join(tmpdir(), "agenthub-install-test-"));
  const kept = Object.entries(process.env).filter(
    ([name]) => !/proxy|^AGENTHUB_|^NO_COLOR$|^PSMODULEPATH$|^COLORTERM$/i.test(name),
  );
  return {
    ...(Object.fromEntries(kept) as Record<string, string>),
    HOME: home,
    LOCALAPPDATA: home,
    LANG: "C.UTF-8",
    TERM: "xterm-256color",
    AGENTHUB_LANG: language,
    AGENTHUB_INSTALL_FROM: from,
    AGENTHUB_INSTALL_NO_OPEN: "1",
  };
}

/** Makes the programs that tell the system answer as a Mac does. */
export function asMac(env: Record<string, string>, version: string, language = "en-US"): void {
  const bin = join(env["HOME"]!, "mac-bin");
  mkdirSync(bin, { recursive: true });
  const answers: Readonly<Record<string, string>> = {
    // An Intel Terminal on an Apple chip says x86_64, and `sysctl` tells the chip.
    uname: 'case "$1" in -s) echo Darwin ;; *) echo x86_64 ;; esac',
    sysctl: "echo 1",
    sw_vers: `echo ${version}`,
    defaults: `printf '(\\n    "%s",\\n    "en-US"\\n)\\n' ${language}`,
  };
  for (const [name, answer] of Object.entries(answers))
    writeFileSync(join(bin, name), `#!/bin/sh\n${answer}\n`, { mode: 0o755 });
  env["PATH"] = `${bin}:${env["PATH"] ?? ""}`;
}

/** Runs a command with its output in a pipe, as the CI does. */
export async function runPlain(command: string[], env: Record<string, string>): Promise<Run> {
  const child = Bun.spawn(command, { env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [out, errors, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { code, out: out + errors, home: env["HOME"]! };
}

/** Puts an older Agent Hub in the home of a person. */
export function addOlderProgram(home: string): void {
  const bin = join(home, ".local", "bin");
  mkdirSync(bin, { recursive: true });
  const target = join(bin, "agenthub");
  writeFileSync(target, "old");
  chmodSync(target, 0o755);
}
