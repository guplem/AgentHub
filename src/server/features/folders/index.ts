import { z } from "zod";
import { CreateFolderBody, type FolderListing } from "../../../shared/folders.ts";
import { get, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import { createFolder, listFolder, type FolderRoots } from "./browse.ts";
import { demoComputer } from "./demo.ts";

const FoldersState = z.object({
  // Replaces the person's home in the picker. Only the demo sets it, so captures never show a real disk.
  home: z.string().nullable(),
});

export { documentsFolder } from "./browse.ts";

function rootsOf(services: Services): () => Promise<FolderRoots> {
  const store = services.store("folders", FoldersState, () => ({ home: null }));
  return async () => {
    const { home } = await store.read();
    return home === null ? { home: null } : { home };
  };
}

export const feature: ServerFeature = {
  name: "folders",
  shared: true,
  routes: (services) => {
    const roots = rootsOf(services);
    return [
      get("/api/folders", async ({ query }): Promise<FolderListing> =>
        listFolder(await roots(), query.get("path")),
      ),
      post("/api/folders", CreateFolderBody, async ({ body }): Promise<FolderListing> => {
        const where = await roots();
        return listFolder(where, await createFolder(where, body.parent, body.name));
      }),
    ];
  },
  demo: async (services) => {
    const home = await demoComputer(services.paths.home);
    await services.store("folders", FoldersState, () => ({ home: null })).write({ home });
  },
};
