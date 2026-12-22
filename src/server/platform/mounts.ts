// The disks of a Linux computer: what is mounted where, and which real disk is behind it.
import { access, readdir, readFile, realpath } from "node:fs/promises";
import { basename, dirname, posix } from "node:path";

export interface Mount {
  // The folder where it shows.
  readonly at: string;
  readonly type: string;
  readonly source: string;
}

// Spaces and a few more characters come as octal codes, such as "\040".
const plain = (value: string): string =>
  value.replace(/\\([0-7]{3})/g, (_, code: string) => String.fromCharCode(Number.parseInt(code, 8)));

// Reads /proc/self/mountinfo: "36 35 98:0 /root /mnt rw,noatime shared:1 - ext4 /dev/sda1 rw".
export function parseMounts(text: string): Mount[] {
  return text.split("\n").flatMap((line) => {
    const [before, after] = line.split(" - ");
    const at = before?.split(" ")[4];
    const [type, source] = after?.split(" ") ?? [];
    return at === undefined || type === undefined || source === undefined
      ? []
      : [{ at: plain(at), type, source: plain(source) }];
  });
}

export function mountOf(path: string, mounts: readonly Mount[]): Mount | null {
  const inside = mounts.filter(({ at }) => {
    const back = posix.relative(at, path);
    return back === "" || (back !== ".." && !back.startsWith("../"));
  });
  // A later mount at the same folder hides the earlier one.
  return inside.reduce<Mount | null>(
    (best, mount) => (best === null || mount.at.length >= best.at.length ? mount : best),
    null,
  );
}

export const mountsOf = async (): Promise<Mount[]> =>
  parseMounts(await readFile("/proc/self/mountinfo", "utf8").catch(() => ""));

// The real disk behind a device: "/dev/sda1" is on "sda". A device made from others, such as an
// encrypted one, is on the disk of its first part.
async function diskBehind(device: string): Promise<string> {
  const name = basename(await realpath(device).catch(() => device));
  const block = await realpath(posix.join("/sys/class/block", name)).catch(() => null);
  if (block === null) return name;
  const [part] = await readdir(posix.join(block, "slaves")).catch(() => []);
  if (part !== undefined) return diskBehind(posix.join("/dev", part));
  const isPart = await access(posix.join(block, "partition")).then(
    () => true,
    () => false,
  );
  return isPart ? basename(dirname(block)) : name;
}

// Which disk holds a real path. Null when nothing tells.
export async function linuxDiskOf(path: string, steps = 4): Promise<string | null> {
  const mount = mountOf(path, await mountsOf());
  if (mount === null) return null;
  const { type, source } = mount;
  if (source.startsWith("/dev/")) return diskBehind(source);
  // An encrypted folder shows what another folder holds.
  if (source.startsWith("/") && steps > 0) return linuxDiskOf(source, steps - 1);
  // The parts of one ZFS pool are on the same disks.
  return `${type}:${type === "zfs" ? (source.split("/")[0] ?? source) : source}`;
}
