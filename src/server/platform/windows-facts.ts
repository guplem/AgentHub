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
  // `type` is the number of Windows: 2 can be taken out, 3 is fixed, 4 is on the network. `disks` are
  // the names of the real disks behind it, when Windows tells.
  drives: z.array(z.object({ letter: z.string(), type: z.number(), disks: z.array(z.string()) })).catch([]),
});
export type WindowsFacts = z.infer<typeof Facts>;

export const noFacts: WindowsFacts = { oneDrive: [], driveFs: [], drives: [] };

// Pure ASCII. The output is UTF-8, so a name with an accent arrives whole.
const script = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$one = @(Get-ChildItem 'HKCU:\\Software\\Microsoft\\OneDrive\\Accounts' | ForEach-Object { $_.GetValue('UserFolder') } | Where-Object { $_ })
$fs = @((Get-ItemProperty 'HKCU:\\Software\\Google\\DriveFS').PerAccountPreferences | Where-Object { $_ })
$links = @(Get-CimInstance Win32_LogicalDiskToPartition)
$drives = @(Get-CimInstance Win32_LogicalDisk | ForEach-Object {
  $id = $_.DeviceID
  $disks = @($links | Where-Object { $_.Dependent.DeviceID -eq $id } | ForEach-Object { ($_.Antecedent.DeviceID -split ',')[0] })
  @{ letter = $id; type = [int]$_.DriveType; disks = $disks }
})
ConvertTo-Json -Depth 4 -Compress @{ oneDrive = $one; driveFs = $fs; drives = $drives }
`;

export function parseFacts(text: string): WindowsFacts {
  try {
    return Facts.parse(JSON.parse(text.trim()));
  } catch {
    return noFacts;
  }
}

// Throws when PowerShell does not answer, so the caller can keep what it knew.
export async function readWindowsFacts(run: RunCommand = runCommand): Promise<WindowsFacts> {
  const argv = ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script];
  const { stdout, exitCode } = await run(argv, { timeoutMs: 20_000 });
  if (exitCode !== 0 || stdout.trim() === "") throw new Error("PowerShell gave no answer.");
  return parseFacts(stdout);
}

// Which disk holds a path. Two letters can be two parts of one disk. Null when nothing tells.
export function windowsDiskOf(path: string, facts: WindowsFacts): string | null {
  const { root } = win32.parse(path);
  if (root.startsWith("\\\\")) return `network:${root.toLowerCase()}`;
  const letter = root.slice(0, 2).toUpperCase();
  if (!/^[A-Z]:$/.test(letter)) return null;
  const drive = facts.drives.find((each) => each.letter.toUpperCase() === letter);
  return drive?.disks[0] ?? letter;
}
