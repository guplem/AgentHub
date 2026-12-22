mkdir -p shots
s() { echo "=== $*"; }
build() {
s system; sw_vers; uname -m; csrutil status; launchctl managername; echo "LANG=${LANG:-} LC_ALL=${LC_ALL:-}"; which sha256sum shasum curl wget; defaults read -g AppleLanguages; locale
s build
case $(uname -m) in arm64) a=arm64 ;; *) a=x64 ;; esac
bun build --compile --minify --target=bun-darwin-$a --define 'AGENTHUB_BUILD={"version":"1.2.3","sha":"x"}' src/server/main.ts --outfile out/agenthub | tail -2
ls -l out; codesign -dvvv out/agenthub 2>&1 | head -20; codesign --verify --strict -v out/agenthub; codesign -d -r- out/agenthub; out/agenthub version; echo "exit $?"
s resign; cp out/agenthub out/signed
codesign --force --sign - --identifier com.triunitystudios.agenthub --requirements '=designated => identifier "com.triunitystudios.agenthub"' out/signed; codesign --verify --strict -vv out/signed; codesign -d -r- out/signed; out/signed version; echo "exit $?"
s curl-gatekeeper
(cd out && exec python3 -m http.server 8123 --bind 127.0.0.1 >/dev/null 2>&1) & web=$!
sleep 2; curl -fsSL -o dl http://127.0.0.1:8123/signed; kill $web; xattr -l dl; echo "xattr end"; spctl --assess -vv -t exec dl; chmod +x dl; ./dl version; echo "exit $?"
}
desktop() {
s app; app="$HOME/Applications/Agent Hub.app"; mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
printf '#!/bin/sh\n{ echo ran; arch; env; } > /tmp/app-ran\n' > "$app/Contents/MacOS/agenthub-launch"; chmod +x "$app/Contents/MacOS/agenthub-launch"
cat > "$app/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleExecutable</key><string>agenthub-launch</string><key>CFBundleIdentifier</key><string>com.triunitystudios.agenthub.app</string><key>CFBundleName</key><string>Agent Hub</string><key>CFBundlePackageType</key><string>APPL</string><key>LSUIElement</key><true/><key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array></dict></plist>
P
open "$app"; echo "open $?"; sleep 4; cat /tmp/app-ran; mdutil -s /; mdfind "kMDItemCFBundleIdentifier == 'com.triunitystudios.agenthub.app'"; open -a "Agent Hub"; echo "open -a $?"
s icns; sips -s format icns src/web/assets/icons/icon-512.png --out /tmp/i.icns; ls -l /tmp/i.icns
s tray; cat > /tmp/tray.js <<'J'
ObjC.import('Cocoa');
function run() {
  const app = $.NSApplication.sharedApplication;
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
  const out = (s) => $.NSFileHandle.fileHandleWithStandardOutput.writeData($(s + '\n').dataUsingEncoding(4));
  ObjC.registerSubclass({ name: 'Target', methods: {
    'pick:': { types: ['void', ['id']], implementation: (s) => { out('pick ' + ObjC.unwrap(s.representedObject)); } },
    'tick:': { types: ['void', ['id']], implementation: (t) => { out('tick'); } } } });
  const target = $.Target.alloc.init;
  const item = $.NSStatusBar.systemStatusBar.statusItemWithLength(-1);
  item.button.title = $('AGENTHUB');
  const menu = $.NSMenu.alloc.init;
  const mi = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent($('Open Agent Hub'), 'pick:', $(''));
  mi.target = target; mi.representedObject = $('open'); menu.addItem(mi);
  item.menu = menu;
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(0.5, target, 'tick:', $(), true);
  out('ready ' + ObjC.unwrap($.NSLocale.preferredLanguages.firstObject));
  $.NSTimer.scheduledTimerWithTimeIntervalTargetSelectorUserInfoRepeats(3, mi.target, 'tick:', $(), false);
  menu.performActionForItemAtIndex(0);
  app.run;
}
J
osascript -l JavaScript /tmp/tray.js > /tmp/tray.out 2>&1 & t=$!; sleep 5; screencapture -x shots/screen.png; echo "shot $?"; cat /tmp/tray.out; kill $t
}
launchd() {
s launchd; mkdir -p ~/Library/LaunchAgents; cat > ~/Library/LaunchAgents/com.probe.plist <<'P'
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>Label</key><string>com.probe</string><key>RunAtLoad</key><true/><key>ProgramArguments</key><array><string>/bin/sh</string><string>-c</string><string>env > /tmp/la.out; launchctl managername >> /tmp/la.out; sleep 100</string></array></dict></plist>
P
g=gui/$(id -u); launchctl bootstrap $g ~/Library/LaunchAgents/com.probe.plist; echo "bootstrap $?"; sleep 2; cat /tmp/la.out; launchctl print $g/com.probe | head -30; launchctl disable $g/com.probe; echo "disable $?"; launchctl print-disabled $g | grep probe; launchctl enable $g/com.probe; launchctl print-disabled $g | grep probe; launchctl kickstart -p $g/com.probe; launchctl bootout $g/com.probe; echo "bootout $?"; launchctl print $g/com.probe; echo "print gone $?"
}
disks() {
s disks; df -P / "$HOME" /Volumes/*; mount; diskutil info -plist / | plutil -convert json -o - - 2>&1 | head -c 3000; echo
hdiutil create -size 40m -fs HFS+ -volname ProbeDisk /tmp/p.dmg >/dev/null; hdiutil attach /tmp/p.dmg; diskutil info -plist /Volumes/ProbeDisk | plutil -convert json -o - - | head -c 3000; echo; diskutil list
s names; cat > /tmp/n.ts <<'T'
import { readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { realpath } from "node:fs/promises";
const hex = (n: string) => [...n].map((c) => c.codePointAt(0)!.toString(16)).join(" ");
for (const root of ["/tmp/names", "/Volumes/ProbeDisk"]) { mkdirSync(root, { recursive: true });
 writeFileSync(root + "/Caf\u00e9.txt", "x"); writeFileSync(root + "/e\u0301t.txt", "x");
 console.log(root, readdirSync(root).map(hex));
 console.log(existsSync(root + "/cafe\u0301.TXT"), await realpath(root + "/cafe\u0301.TXT").then((p) => hex(p.slice(-10))), await realpath(root.toUpperCase())); }
console.log(process.platform, Intl.DateTimeFormat().resolvedOptions().locale, Bun.which("caffeinate"));
const t = Bun.spawn(["sh","-c","stty size; echo hi"], { terminal: { cols: 100, rows: 20, data: (_t: unknown, d: Uint8Array) => process.stdout.write(d) } } as never); console.log(await t.exited);
T
bun /tmp/n.ts
}
rest() {
s cloud; ls -la ~/Library/CloudStorage "$HOME/Library/Mobile Documents" 2>&1; defaults read MobileMeAccounts 2>&1 | head; ls -lde@ ~/Documents ~/Desktop
s caffeinate; sleep 5 & p=$!; caffeinate -i -w $p & sleep 1; pmset -g assertions | grep -i caffeinate; wait $p; sleep 1; pgrep caffeinate; echo "gone $?"
}
ai() {
s ai
one() {
  echo "--- $1"; curl -fsSL "$1" -o "/tmp/$2.sh"; echo "curl $?"
  env -i HOME="$HOME" PATH=/usr/bin:/bin:/usr/sbin:/sbin CODEX_NON_INTERACTIVE=1 bash "/tmp/$2.sh" </dev/null 2>&1 | tail -8
  ls -l ~/.local/bin/$2; env -i HOME="$HOME" PATH=/usr/bin:/bin:/usr/sbin:/sbin ~/.local/bin/$2 --version 2>&1 | head -2
}
one https://claude.ai/install.sh claude > /tmp/ai1 2>&1 &
one https://chatgpt.com/codex/install.sh codex > /tmp/ai2 2>&1 &
one https://antigravity.google/cli/install.sh agy > /tmp/ai3 2>&1 &
one https://pi.dev/install.sh pi > /tmp/ai4 2>&1 &
wait; cat /tmp/ai[1-4]
}
for part in build desktop launchd disks rest ai; do ( $part ) > /tmp/part-$part 2>&1 & done
wait
cat /tmp/part-*
exit 0
