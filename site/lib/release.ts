import { z } from "zod";
import { repositoryName } from "../config.ts";

const release = z.object({ tag_name: z.string(), assets: z.array(z.object({ name: z.string() })) });
const needed = ["install.ps1", "install.sh", "uninstall.ps1", "uninstall.sh"];

type Ask = (address: string, init: RequestInit) => Promise<Response>;

// The version of the latest published release, or null when there is none yet. Only "not found"
// means none: any other failure throws, so the build stops and the page that is live stays.
export async function readRelease(ask: Ask = fetch): Promise<string | null> {
  const token = process.env["GH_TOKEN"];
  const answer = await ask(`https://api.github.com/repos/${repositoryName}/releases/latest`, {
    headers: {
      Accept: "application/vnd.github+json",
      ...(token === undefined || token === "" ? {} : { Authorization: `Bearer ${token}` }),
    },
  });
  if (answer.status === 404) return null;
  if (!answer.ok) throw new Error(`GitHub answered ${String(answer.status)} for the latest release.`);
  const { tag_name: tag, assets } = release.parse(await answer.json());
  const missing = needed.filter((name) => !assets.some((asset) => asset.name === name));
  if (missing.length > 0) throw new Error(`The release ${tag} has no ${missing.join(", ")}.`);
  return tag.replace(/^v/, "");
}
