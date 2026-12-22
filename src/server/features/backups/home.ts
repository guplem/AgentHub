// Where the agents live. The person picks a folder, new agents go there, and the agents that another
// computer left in it join the list. Nothing here moves or copies the files of an agent.
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import type { BackupsView } from "../../../shared/backups.ts";
import type { Chat } from "../../../shared/chats.ts";
import {
  inBackupFolder,
  type CloudChoices,
  type FolderLook,
  type HomeBody,
  type LivingAgent,
  type UseBody,
} from "../../../shared/protection.ts";
import type { Services } from "../../services.ts";
import { agentsOf, samePath } from "../agents/index.ts";
import { chatArchive } from "../chats/index.ts";
import { readChats } from "./chats.ts";
import { backupError } from "./errors.ts";
import { realOrGiven, type Guard } from "./guard.ts";
import type { BackupManager } from "./manager.ts";
import { aroundBackup } from "./new-place.ts";
import { residentsIn, type FoundResident } from "./residents.ts";
import { fullPath, within } from "./scan.ts";
import { folderSource } from "./sources.ts";

// The folder for the agents in a cloud folder, as in Documents.
const agentsFolder = "Agents";
// A cloud folder can hold thousands of folders, and each question to it can be slow.
const mostFolders = 200;

const isFolder = async (path: string): Promise<boolean> =>
  (await stat(fullPath(path)).catch(() => null))?.isDirectory() === true;

async function isAgent(folder: string): Promise<boolean> {
  for (const name of ["AGENTS.md", "CLAUDE.md"])
    if ((await stat(fullPath(join(folder, name))).catch(() => null))?.isFile() === true) return true;
  return false;
}

async function foldersIn(folder: string): Promise<string[]> {
  const names = await readdir(fullPath(folder)).catch(() => []);
  return names
    .filter((name) => !name.startsWith(".") && !inBackupFolder(name))
    .sort((a, b) => a.localeCompare(b))
    .slice(0, mostFolders)
    .map((name) => join(folder, name));
}

interface Living extends LivingAgent {
  // What Agent Hub kept about it, one for each computer that had it.
  readonly known: readonly FoundResident[];
}

export class HomeOfAgents {
  readonly #services: Services;
  readonly #manager: BackupManager;

  constructor(services: Services, manager: BackupManager) {
    this.#services = services;
    this.#manager = manager;
  }

  async #guard(): Promise<Guard> {
    await this.#manager.known();
    return this.#manager.guard;
  }

  async choices(): Promise<CloudChoices> {
    const found: CloudChoices = [];
    for (const { program, path } of (await this.#guard()).clouds) {
      // The first folder of a Google Drive is the person's own one. The others belong to a team.
      const other = program === "google-drive" && found.some((each) => each.program === program);
      if (!other && (await isFolder(path))) found.push({ program, path });
    }
    return found;
  }

  async look(given: string): Promise<FolderLook> {
    const path = await this.#folder(given);
    const { program, root, sameDisk } = await (await this.#guard()).spotAt(path);
    const living = await this.#living(path, root);
    const names = new Set(living.map((agent) => agent.name.toLowerCase()));
    const mine = await agentsOf(this.#services).list();
    for (const agent of mine) names.add(agent.name.toLowerCase());
    const copies = (await (await folderSource(path))?.list().catch(() => [])) ?? [];
    return {
      path,
      online: program,
      // The person can also take back what they said before.
      ask: sameDisk && (program === null || program === "other"),
      sameDisk,
      home: homeIn(path, root),
      living: living.map(({ folder, name, color, icon }) => ({ folder, name, color, icon })),
      copies: copies.filter((copy) => !names.has(copy.name.toLowerCase())).length,
    };
  }

  // New agents go to this folder from now on. A cloud folder also becomes a place, for the chats and
  // for the agents that live somewhere else.
  async choose({ path: given, online }: HomeBody): Promise<BackupsView> {
    const path = await this.#folder(given);
    const real = await realOrGiven(path);
    for (const agent of await agentsOf(this.#services).list())
      if (within(await realOrGiven(agent.folder), real)) throw backupError("inside-agent");
    if (online !== undefined) await this.#manager.say(path, online);
    const { program, root } = await (await this.#guard()).spotAt(path);
    const home = homeIn(path, root);
    await mustTakeFiles(home);
    if (program !== null && !this.#manager.guard.hasPlaceIn(root ?? path)) await this.#manager.addPlace(path);
    await agentsOf(this.#services).setHome(home);
    await this.#manager.refresh();
    return this.#manager.view();
  }

  // Adds agents that live in the folder already, with the chats that another computer left there.
  async use({ path: given, folders }: UseBody): Promise<Agent[]> {
    const path = await this.#folder(given);
    const living = await this.#living(path, (await (await this.#guard()).spotAt(path)).root);
    const wanted = folders.map((folder) => living.find((agent) => samePath(agent.folder, folder)));
    const found = wanted.filter((agent) => agent !== undefined);
    if (found.length < wanted.length) throw backupError("not-found");
    const added: Agent[] = [];
    for (const agent of found) added.push(await this.#add(agent));
    return added;
  }

  async #add({ folder, name, color, icon, known }: Living): Promise<Agent> {
    const agents = agentsOf(this.#services);
    const chats = new Map<string, Chat>();
    // Two computers can have gone on in one chat. The one with more in it wins.
    for (const resident of known)
      for (const chat of (await readChats(resident.chats)).chats)
        if (chat.turns.length >= (chats.get(chat.id)?.turns.length ?? 0)) chats.set(chat.id, chat);
    // As in a restore: the chats wait, hidden, until their agent is there.
    const held = await chatArchive(this.#services)?.hold([...chats.values()], { agentId: null, folder });
    let agent: Agent;
    try {
      agent = await agents.add({ folder, name, color });
    } catch (error) {
      await held?.drop();
      throw error;
    }
    await held?.show(agent);
    return agents.update(agent.id, { icon });
  }

  // The real folder that the person means. The backup folder itself means the one around it.
  async #folder(given: string): Promise<string> {
    if (!isAbsolute(given)) throw backupError("folder-missing");
    const path = aroundBackup(resolve(given));
    if (inBackupFolder(path)) throw backupError("inside-backup");
    if (!(await isFolder(path))) throw backupError("folder-missing");
    return path;
  }

  // The agents in the folder, or in its "Agents" folder, that are not in the list.
  async #living(path: string, root: string | null): Promise<Living[]> {
    const mine = (await agentsOf(this.#services).list()).map((agent) => agent.folder);
    // A record may name a folder beside the place, but never one outside the cloud folder.
    const places = root === null || samePath(root, path) ? [path] : [root, path];
    const records = (await Promise.all(places.map(residentsIn))).flat();
    const residents = records.filter((each) => within(root ?? path, each.folder));
    const seen = [
      ...residents.map((each) => each.folder),
      ...(await foldersIn(path)),
      ...(await foldersIn(join(path, agentsFolder))),
    ];
    const folders = seen.filter(
      (folder, index) =>
        !inBackupFolder(folder) &&
        seen.findIndex((other) => samePath(other, folder)) === index &&
        !mine.some((other) => samePath(other, folder)),
    );
    const checked = await Promise.all(
      folders.map(async (folder) => ((await isAgent(folder)) ? folder : null)),
    );
    return checked
      .filter((folder) => folder !== null)
      .map((folder): Living => {
        const known = residents.filter((each) => samePath(each.folder, folder));
        const last = known.at(-1);
        return {
          folder,
          name: last?.name ?? basename(folder),
          color: last?.color ?? "blue",
          icon: last?.icon ?? "bot",
          known,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

// The top of a cloud folder holds everything of the person, so the agents get a folder of their own.
const homeIn = (path: string, root: string | null): string =>
  root !== null && samePath(root, path) ? join(path, agentsFolder) : path;

async function mustTakeFiles(folder: string): Promise<void> {
  const probe = fullPath(join(folder, `.agent-hub-${crypto.randomUUID()}`));
  try {
    await mkdir(fullPath(folder), { recursive: true });
    await writeFile(probe, "");
  } catch {
    throw backupError("cannot-write");
  } finally {
    await rm(probe, { force: true }).catch(() => undefined);
  }
}
