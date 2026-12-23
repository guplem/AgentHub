// Where the agents live. The person picks a folder, new agents go there, and the agents that another
// computer left in it join the list. Nothing here moves or copies the files of an agent.
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { Agent } from "../../../shared/agents.ts";
import type { BackupsView } from "../../../shared/backups.ts";
import {
  inBackupFolder,
  type CloudChoices,
  type FolderLook,
  type HomeBody,
  type LivingAgent,
  type UseBody,
  type UsedAgents,
} from "../../../shared/protection.ts";
import { HttpError } from "../../http/router.ts";
import { isDriveTop, ownFolderOf } from "../../platform/cloud-folders.ts";
import type { Services } from "../../services.ts";
import { agentsOf, agentsOfOthers, samePath } from "../agents/index.ts";
import { recordsAround, type ChatArrivals } from "./arrivals.ts";
import { backupError } from "./errors.ts";
import { realOrGiven, type Guard } from "./guard.ts";
import type { BackupManager } from "./manager.ts";
import { aroundBackup } from "./new-place.ts";
import { foldersIn, type FoundResident } from "./residents.ts";
import { fullPath, within } from "./scan.ts";
import { folderSource } from "./sources.ts";

const isFolder = async (path: string): Promise<boolean> =>
  (await stat(fullPath(path)).catch(() => null))?.isDirectory() === true;

async function isAgent(folder: string): Promise<boolean> {
  for (const name of ["AGENTS.md", "CLAUDE.md"])
    if ((await stat(fullPath(join(folder, name))).catch(() => null))?.isFile() === true) return true;
  return false;
}

export class HomeOfAgents {
  readonly #services: Services;
  readonly #manager: BackupManager;
  readonly #arrivals: ChatArrivals;

  constructor(services: Services, manager: BackupManager, arrivals: ChatArrivals) {
    this.#arrivals = arrivals;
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
      if (!other && (await isFolder(path))) found.push({ program, path: await ownFolderOf(path) });
    }
    return found;
  }

  async look(given: string): Promise<FolderLook> {
    const path = await this.#folder(given);
    const { program, root, sameDisk } = await (await this.#guard()).spotAt(path);
    const { living, records } = await this.#living(path, root);
    const mine = await agentsOf(this.#services).list();
    const theirs = await agentsOfOthers(this.#services);
    // Such a copy is of an agent that is here, or that waits here. When unsure, it counts.
    const known = new Set([...records, ...mine, ...theirs].map((each) => each.id));
    const names = new Set([...living, ...mine].map((agent) => agent.name.toLowerCase()));
    const copies = (await (await folderSource(path))?.list().catch(() => [])) ?? [];
    const others = copies.filter((copy) =>
      copy.agentId === null ? !names.has(copy.name.toLowerCase()) : !known.has(copy.agentId),
    );
    return {
      path,
      online: program,
      // The person can also take back what they said before.
      ask: sameDisk && (program === null || program === "other"),
      sameDisk,
      home: homeIn(path, root, this.#services.profile.agentsFolder),
      living,
      copies: others.length,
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
    const home = homeIn(path, root, this.#services.profile.agentsFolder);
    await mustTakeFiles(home);
    if (program !== null && !this.#manager.guard.hasPlaceIn(root ?? path))
      await this.#manager.addPlace(path).catch((error: unknown) => {
        // The place is there under another way to it, which is all that this needs.
        if (!(error instanceof HttpError) || error.message !== "already-added") throw error;
      });
    await agentsOf(this.#services).setHome(home);
    await this.#manager.refresh();
    return this.#manager.view();
  }

  // The person says that no program keeps this folder online after all.
  async takeBack(given: string): Promise<BackupsView> {
    await this.#manager.say(await this.#folder(given), false);
    return this.#manager.view();
  }

  // The agents live somewhere else than on this disk, which only takes copies. A home on it goes back
  // to the usual folder.
  async leave(given: string): Promise<void> {
    const path = await this.#folder(given);
    const { parent } = await agentsOf(this.#services).defaults();
    if (within(path, await realOrGiven(parent))) await agentsOf(this.#services).setHome(null);
  }

  // Adds agents that live in the folder already, with the chats that another computer left there. One
  // that is in the list already, such as after a failure in the middle, counts as added.
  async use({ path: given, folders }: UseBody): Promise<UsedAgents> {
    const path = await this.#folder(given);
    const { living } = await this.#living(path, (await (await this.#guard()).spotAt(path)).root);
    const agents = agentsOf(this.#services);
    const mine = await agents.list();
    const plan = folders.map((folder) => ({
      here: mine.find((agent) => samePath(agent.folder, folder)),
      waits: living.find((agent) => samePath(agent.folder, folder)),
    }));
    if (plan.some(({ here, waits }) => here === undefined && waits === undefined))
      throw backupError("not-found");
    const used: Agent[] = [];
    for (const { here, waits } of plan) {
      if (here !== undefined) used.push(here);
      else if (waits !== undefined) {
        const { folder, name, color, icon } = waits;
        const agent = await agents.add({ folder, name, color });
        used.push(await agents.update(agent.id, { icon }));
      }
    }
    return { agents: used, chatsOnTheWay: (await this.#arrivals.bring()) > 0 };
  }

  // The real folder that the person means. The backup folder itself means the one around it.
  async #folder(given: string): Promise<string> {
    if (!isAbsolute(given)) throw backupError("folder-missing");
    const path = aroundBackup(resolve(given));
    if (inBackupFolder(path)) throw backupError("inside-backup");
    if (!(await isFolder(path))) throw backupError("folder-missing");
    // Two ways to one folder must not give two agents.
    const real = await realOrGiven(path);
    if (inBackupFolder(real)) throw backupError("inside-backup");
    return real;
  }

  // The agents in the folder, or in its "Agents" folder, that are not in the list of anybody here.
  async #living(
    path: string,
    root: string | null,
  ): Promise<{ readonly living: LivingAgent[]; readonly records: readonly FoundResident[] }> {
    const list = [...(await agentsOf(this.#services).list()), ...(await agentsOfOthers(this.#services))];
    const known = await Promise.all(list.map((agent) => realOrGiven(agent.folder)));
    // A record may name a folder beside the place, but never one outside the cloud folder.
    const records = (await recordsAround(root, [path])).filter((each) => within(root ?? path, each.folder));
    const seen = await Promise.all(
      [
        ...records.map((each) => each.folder).filter((folder) => within(path, folder)),
        ...(await foldersIn(path)),
        ...(await foldersIn(join(path, this.#services.profile.agentsFolder))),
      ].map(realOrGiven),
    );
    const folders = seen.filter(
      (folder, index) =>
        !inBackupFolder(folder) &&
        seen.findIndex((other) => samePath(other, folder)) === index &&
        !known.some((other) => samePath(other, folder)),
    );
    const checked = await Promise.all(
      folders.map(async (folder) => ((await isAgent(folder)) ? folder : null)),
    );
    const living = checked
      .filter((folder) => folder !== null)
      .map((folder): LivingAgent => {
        const last = records.findLast((each) => samePath(each.folder, folder));
        const name = (last?.name ?? "").trim() || basename(folder);
        return {
          folder,
          name: name.slice(0, 80),
          color: last?.color ?? "blue",
          icon: last?.icon ?? "bot",
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { living, records };
  }
}

// The top of a cloud folder holds everything of the person, so the agents get a folder of their own.
const homeIn = (path: string, root: string | null, agentsFolder: string): string =>
  root !== null && (samePath(root, path) || (isDriveTop(root) && samePath(root, dirname(path))))
    ? join(path, agentsFolder)
    : path;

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
