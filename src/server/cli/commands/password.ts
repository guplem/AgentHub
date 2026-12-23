import { mainProfile } from "../../../shared/profiles.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { profilesStore } from "../../profiles/store.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { messages } from "../messages/password.ts";

// The way out for a person who forgot the password of their profile and has no phone connected.
export const command: Command = {
  name: "password",
  summary: "Take the password of a profile away: agenthub password remove <name>.",
  run: async (context) => {
    const say = (key: keyof (typeof messages)["en"], values?: Record<string, string>): string =>
      `${translate(messages, systemLanguage(context.env), key, values)}\n`;
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    const store = profilesStore(agenthubPaths(config.home));
    const { main, others } = await store.read();
    const locked = [{ ...main, id: mainProfile }, ...others].filter((each) => each.password !== null);
    if (locked.length === 0) {
      context.out(say("none"));
      return exitCodes.clean;
    }
    const [action, ...rest] = context.argv;
    const wanted = rest.join(" ").trim().toLocaleLowerCase();
    const found = locked.find((each) => each.name?.toLocaleLowerCase() === wanted);
    if (action !== "remove" || found === undefined) {
      context.err(say("usage", { names: locked.map((each) => each.name ?? "").join(", ") }));
      return exitCodes.badConfig;
    }
    await store.update((state) =>
      found.id === mainProfile
        ? { ...state, main: { ...state.main, password: null } }
        : {
            ...state,
            others: state.others.map((other) =>
              other.id === found.id ? { ...other, password: null } : other,
            ),
          },
    );
    context.out(say("removed", { name: found.name ?? "" }));
    return exitCodes.clean;
  },
};
