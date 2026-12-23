// Which programs a release publishes, from the files that the builds made.
import { macosAssets, releaseAssets } from "../../src/server/platform/release-files.ts";

// The two Mac files go together: with one of them alone, half of the Macs would get no update. A release
// without them is whole for Windows and Linux, and the Macs wait for the next one.
export function assetsToPublish(made: readonly string[]): {
  readonly files: string[];
  // The files of Windows and Linux that are not there. A release with one missing must not go out.
  readonly missing: string[];
} {
  const macs = macosAssets.every((name) => made.includes(name)) ? macosAssets : [];
  return {
    files: [...releaseAssets.filter((name) => made.includes(name)), ...macs],
    missing: releaseAssets.filter((name) => !made.includes(name)),
  };
}
