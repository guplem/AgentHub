// What Windows tells about its drives and its cloud programs, in one question to PowerShell. It needs
// no administrator. Each part that fails is left out, and the rest still counts.
import { win32 } from "node:path";
import { z } from "zod";
import { runCommand, type RunCommand } from "./command.ts";

const Facts = z.object({
  // The folders of the OneDrive accounts.
  oneDrive: z.array(z.string()).catch([]),
  // The settings of Google Drive, as its own text.
  driveFs: z.array(z.string()).catch([]),
  // Which of the cloud programs run now.
  running: z.array(z.string()).catch([]),
  // `type` is the number of Windows: 2 can be taken out, 3 is fixed, 4 is on the network. `disks` are
  // the names of the real disks behind it, when Windows tells.
  drives: z.array(z.object({ letter: z.string(), type: z.number(), disks: z.array(z.string()) })).catch([]),
});
export type WindowsFacts = z.infer<typeof Facts>;

// Pure ASCII. The output is UTF-8, so a name with an accent arrives whole.
const script = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$one = @(Get-ChildItem 'HKCU:\\Software\\Microsoft\\OneDrive\\Accounts' | ForEach-Object { $_.GetValue('UserFolder') } | Where-Object { $_ })
$fs = @((Get-ItemProperty 'HKCU:\\Software\\Google\\DriveFS').PerAccountPreferences | Where-Object { $_ })
$running = @(Get-Process -Name OneDrive, GoogleDriveFS, Dropbox | Select-Object -ExpandProperty Name -Unique)
$links = @(Get-CimInstance Win32_LogicalDiskToPartition)
$drives = @(Get-CimInstance Win32_LogicalDisk | ForEach-Object {
  $id = $_.DeviceID
  $disks = @($links | Where-Object { $_.Dependent.DeviceID -eq $id } | ForEach-Object { ($_.Antecedent.DeviceID -split ',')[0] })
  @{ letter = $id; type = [int]$_.DriveType; disks = $disks }
})
ConvertTo-Json -Depth 4 -Compress @{ running = $running; oneDrive = $one; driveFs = $fs; drives = $drives }
`;

// Throws on words that are no answer.
export const parseFacts = (text: string): WindowsFacts => Facts.parse(JSON.parse(text.trim()));

// Throws when PowerShell does not answer, so the caller can keep what it knew.
export async function readWindowsFacts(run: RunCommand = runCommand): Promise<WindowsFacts> {
  const argv = ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script];
  const { stdout, exitCode } = await run(argv, { timeoutMs: 20_000 });
  if (exitCode !== 0 || stdout.trim() === "") throw new Error("PowerShell gave no answer.");
  return parseFacts(stdout);
}

const fixed = 3;
const doubtfulDisk = "fixed?";

// Which disk holds a path. Two letters can be two parts of one disk. A fixed drive whose disk
// Windows does not tell gives `doubtfulDisk`. Null when nothing tells.
export function windowsDiskOf(path: string, facts: WindowsFacts): string | null {
  const { root } = win32.parse(path);
  if (root.startsWith("\\\\")) return `network:${root.toLowerCase()}`;
  const letter = root.slice(0, 2).toUpperCase();
  if (!/^[A-Z]:$/.test(letter)) return null;
  const drive = facts.drives.find((each) => each.letter.toUpperCase() === letter);
  if (drive === undefined) return null;
  const [disk] = drive.disks;
  if (drive.type !== fixed) return `out:${disk ?? letter}`;
  return disk === undefined ? doubtfulDisk : `disk:${disk}`;
}

// True when two disks are one, or may be. A drive that can be taken out, or is on the network, is
// never the fixed disk of the computer.
export function mayBeOneDisk(a: string | null, b: string | null): boolean {
  if (a === null || b === null || a === b) return true;
  const doubt = a === doubtfulDisk || b === doubtfulDisk;
  return doubt && [a, b].every((disk) => disk === doubtfulDisk || disk.startsWith("disk:"));
}
