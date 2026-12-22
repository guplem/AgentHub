import { describe, expect, test } from "bun:test";
import {
  holds,
  protectionOf,
  roleOf,
  syncedRootOf,
  type AgentSpot,
  type PlaceSpot,
  type Surrounding,
  type SyncedRoot,
} from "../../../../../src/server/features/backups/protection.ts";

interface System {
  readonly windows: boolean;
  readonly home: string;
  readonly drive: string;
  readonly inDrive: string;
  readonly otherInDrive: string;
  readonly documents: string;
  readonly disk: string;
  readonly onDisk: string;
}

const systems: Record<string, System> = {
  windows: {
    windows: true,
    home: "C:\\Users\\Ana\\AppData\\Roaming\\AgentHub\\state\\daily",
    drive: "G:\\Mi unidad",
    inDrive: "g:\\mi unidad\\Agents\\Clase",
    otherInDrive: "G:\\Mi unidad\\Copias",
    documents: "C:\\Users\\Ana\\Documents\\Agents\\Clase",
    disk: "D:\\",
    onDisk: "D:\\Agents\\Clase",
  },
  linux: {
    windows: false,
    home: "/home/ana/.config/agenthub/state/daily",
    drive: "/home/ana/Dropbox",
    inDrive: "/home/ana/Dropbox/Agents/Clase",
    otherInDrive: "/home/ana/Dropbox/Copias",
    documents: "/home/ana/Documents/Agents/Clase",
    disk: "/media/ana/USB",
    onDisk: "/media/ana/USB/Agents/Clase",
  },
};

for (const [name, at] of Object.entries(systems)) {
  describe(name, () => {
    const roots: readonly SyncedRoot[] = [{ program: "google-drive", path: at.drive }];
    const agent = (path: string, disk: string, more: Partial<AgentSpot> = {}): AgentSpot => ({
      path,
      disk,
      ownRemote: false,
      linksOut: false,
      ...more,
    });
    const folder = (path: string, disk: string): PlaceSpot => ({ kind: "folder", path, disk });
    const computer: PlaceSpot = { kind: "computer", path: at.home, disk: "main" };
    const github: PlaceSpot = { kind: "github", path: "ana/agent-hub-backup", disk: null };
    const facts = (...places: PlaceSpot[]): Surrounding => ({
      windows: at.windows,
      synced: roots,
      places: [computer, ...places],
    });
    const cloud = agent(at.inDrive, "main");
    const plain = agent(at.documents, "main");

    test("an agent in a synced folder is online, and gets no second copy in the same cloud", () => {
      const same = folder(at.drive, "main");
      const beside = folder(at.otherInDrive, "main");
      expect(protectionOf(cloud, facts())).toEqual({
        by: "online",
        program: "google-drive",
        chatsHere: true,
      });
      expect(protectionOf(cloud, facts(same))).toMatchObject({ by: "online", chatsHere: false });
      expect(roleOf(cloud, same, facts(same))).toBe("chats");
      expect(roleOf(cloud, beside, facts(beside))).toBe("chats");
      expect(roleOf(cloud, folder(at.disk, "usb"), facts())).toBe("whole");
      expect(roleOf(cloud, github, facts())).toBe("whole");
    });

    test("only an agent in a synced folder keeps its days on this computer", () => {
      expect(roleOf(cloud, computer, facts())).toBe("whole");
      expect(roleOf(plain, computer, facts())).toBe("none");
      expect(roleOf(agent(at.onDisk, "usb"), computer, facts())).toBe("none");
    });

    test("an agent outside the synced folder is copied into it", () => {
      const place = folder(at.drive, "main");
      expect(roleOf(plain, place, facts(place))).toBe("whole");
      // The folder is on the same disk, but the program sends it away.
      expect(protectionOf(plain, facts(place)).by).toBe("copied");
    });

    test("a copy on the same disk protects less, and another disk or GitHub protects", () => {
      expect(protectionOf(plain, facts()).by).toBe("none");
      expect(protectionOf(plain, facts(folder(at.otherInDrive, "main"))).by).toBe("copied");
      const near = folder(at.windows ? "C:\\Copias" : "/home/ana/Copias", "main");
      expect(protectionOf(plain, facts(near)).by).toBe("same-disk");
      expect(protectionOf(plain, facts(near, folder(at.disk, "usb"))).by).toBe("copied");
      expect(protectionOf(plain, facts(github)).by).toBe("copied");
    });

    test("an agent that lives on the backup disk itself has only that disk", () => {
      const lives = agent(at.onDisk, "usb");
      const place = folder(at.disk, "usb");
      expect(roleOf(lives, place, facts(place))).toBe("whole");
      expect(protectionOf(lives, facts(place)).by).toBe("same-disk");
      expect(protectionOf(lives, facts()).by).toBe("none");
    });

    test("a disk that nobody can tell counts as the same one", () => {
      expect(protectionOf(plain, facts({ kind: "folder", path: at.disk, disk: null })).by).toBe("same-disk");
    });

    test("an agent with its own copy counts as such, and GitHub leaves it alone", () => {
      const own = agent(at.documents, "main", { ownRemote: true });
      expect(protectionOf(own, facts()).by).toBe("own-copy");
      expect(protectionOf(own, facts(github))).toMatchObject({ by: "own-copy", chatsHere: true });
      expect(protectionOf(own, facts(folder(at.disk, "usb")))).toMatchObject({ by: "copied" });
    });

    test("an agent with a link out of the cloud folder needs a full copy", () => {
      const linked = agent(at.inDrive, "main", { linksOut: true });
      const same = folder(at.drive, "main");
      expect(roleOf(linked, same, facts(same))).toBe("whole");
      expect(roleOf(linked, computer, facts())).toBe("whole");
      expect(protectionOf(linked, facts(same)).by).toBe("copied");
      expect(protectionOf(linked, facts()).by).toBe("same-disk");
    });

    test("with its copies off, only the place of the folder counts", () => {
      const off = { ...facts(folder(at.disk, "usb")), places: [] };
      expect(protectionOf(cloud, off).by).toBe("online");
      expect(protectionOf(plain, off).by).toBe("none");
    });

    test("the nearest synced folder wins, and a name that only starts the same does not count", () => {
      const inner: SyncedRoot = { program: "dropbox", path: at.otherInDrive };
      expect(syncedRootOf(at.otherInDrive, [...roots, inner], at.windows)?.program).toBe("dropbox");
      expect(syncedRootOf(`${at.drive} vieja`, roots, at.windows)).toBeNull();
      expect(holds(at.drive, at.drive, at.windows)).toBe(true);
    });
  });
}

test("Windows ignores capitals, Linux does not", () => {
  expect(holds("C:\\Users\\Ana\\OneDrive", "c:\\users\\ana\\onedrive\\x", true)).toBe(true);
  expect(holds("/home/ana/Dropbox", "/home/ana/dropbox/x", false)).toBe(false);
  expect(holds("\\\\nas\\ana", "\\\\nas\\ana\\Agents", true)).toBe(true);
  expect(holds("C:\\", "D:\\x", true)).toBe(false);
});
