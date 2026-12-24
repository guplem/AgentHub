import type { TurnLevel } from "../../../shared/levels.ts";
import type { AcpClient, AcpOption } from "./acp.ts";

const wanted = { basic: ["low", "minimal"], maximum: ["extra", "xhigh", "high"] } as const;

const thinkingOf = (client: AcpClient, session: string): AcpOption | undefined =>
  client.options(session).find((option) => option.category === "thought_level");

// How long the model thinks. The model stays the one of the person, because each plan has its own. The
// session keeps the choice, and the program's settings do not change. A model with no such choice, or an
// older program, works as it does by itself.
export async function setLevel(
  client: AcpClient,
  session: string,
  folder: string,
  turn: TurnLevel | undefined,
): Promise<void> {
  if (turn === undefined || (turn.level === "normal" && !turn.changed)) return;
  const option = thinkingOf(client, session);
  if (option === undefined) return;
  try {
    let value: string | undefined;
    if (turn.level === "normal") {
      // Only a new session tells what the program does by itself.
      const fresh = await client.newSession(folder);
      value = thinkingOf(client, fresh)?.current;
      await client.closeSession(fresh).catch(() => undefined);
    } else {
      const { values } = option;
      value = wanted[turn.level]
        .map((name) =>
          values.find((one) => [one.value, one.name].some((each) => each.toLowerCase() === name)),
        )
        .find((one) => one !== undefined)?.value;
    }
    if (value !== undefined && value !== "" && value !== option.current)
      await client.setOption(session, option.id, value);
  } catch {
    // The answer matters more than its level.
  }
}
