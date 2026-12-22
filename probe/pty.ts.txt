import { writeFileSync } from "node:fs";
const [out, lang, from, cancel] = process.argv.slice(2);
const ev: [number, string][] = []; const t0 = performance.now(); const dec = new TextDecoder();
const cols = Number(process.env.COLS ?? 100);
const child = Bun.spawn(["powershell.exe", "-NoProfile", "-NoLogo", "-ExecutionPolicy", "Bypass", ...(cancel ? ["-NoExit"] : []), "-File", "probe\\person.ps1"], {
  env: { ...process.env, PSModulePath: "", AGENTHUB_LANG: lang!, AGENTHUB_INSTALL_FROM: from!, AGENTHUB_TRAY: "0" } as Record<string, string>,
  terminal: { cols, rows: 30, data: (_t, b) => { ev.push([(performance.now() - t0) / 1000, dec.decode(b, { stream: true })]); } },
});
console.log("terminal", child.terminal !== undefined);
if (cancel) { setTimeout(() => child.terminal!.write("\x03"), Number(cancel) * 1000); setTimeout(() => child.terminal!.write('"cursor=$([Console]::CursorVisible) lang=$env:AGENTHUB_LANG fn=$((ls function:).Count)"\r'), Number(cancel) * 1000 + 3000); setTimeout(() => child.terminal!.write("exit\r"), Number(cancel) * 1000 + 6000); }
const code = await Promise.race([child.exited, Bun.sleep(120000).then(() => -99)]);
writeFileSync(out!, JSON.stringify({ cols, rows: 30, events: ev, code }));
console.log(out, code, ev.length); process.exit(0);
