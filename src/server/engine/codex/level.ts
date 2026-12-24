import type { TurnLevel } from "../../../shared/levels.ts";
import { listOf, recordOf, textOf, type RpcPeer, type RpcRecord } from "../../platform/json-rpc.ts";
import { answerTimeoutMs } from "./client.ts";

const effortsOf = (model: RpcRecord): string[] =>
  listOf(model["supportedReasoningEfforts"]).map((each) => textOf(each["reasoningEffort"]));

// OpenAI changes the names of its models often, and says in words which one is small.
const small = /affordable|easier|simpler|lightweight|cheap/i;

// The model and the effort of a turn. The thread keeps them for its next turns, so a level that
// changed sets both again. The person's own choice in Codex counts as normal.
export function chooseModel(models: readonly RpcRecord[], config: RpcRecord, turn: TurnLevel): RpcRecord {
  const own = textOf(config["model"]);
  const usual =
    models.find((each) => textOf(each["model"]) === own) ?? models.find((each) => each["isDefault"] === true);
  if (turn.level === "basic") {
    const current = models.filter((each) => (each["upgrade"] ?? null) === null);
    // A provider of the person's own may not have the models of OpenAI.
    const other = textOf(config["model_provider"]) !== "";
    const picked =
      (other ? undefined : current.find((each) => small.test(textOf(each["description"])))) ?? usual;
    if (picked === undefined) return {};
    return {
      model: textOf(picked["model"]),
      ...(effortsOf(picked).includes("low") ? { effort: "low" } : {}),
    };
  }
  const model = own === "" ? textOf(usual?.["model"]) : own;
  const back = turn.changed && model !== "" ? { model } : {};
  if (turn.level === "maximum") {
    const effort = ["xhigh", "high"].find((each) => usual !== undefined && effortsOf(usual).includes(each));
    return { ...back, ...(effort === undefined ? {} : { effort }) };
  }
  const effort = textOf(config["model_reasoning_effort"]) || textOf(usual?.["defaultReasoningEffort"]);
  return { ...back, ...(effort === "" ? {} : { effort }) };
}

// A Codex that does not answer these questions works as it does by itself.
export async function levelParams(peer: RpcPeer, turn: TurnLevel | undefined): Promise<RpcRecord> {
  if (turn === undefined || (turn.level === "normal" && !turn.changed)) return {};
  const ask = (method: string, params: RpcRecord): Promise<RpcRecord> =>
    peer.request(method, params, answerTimeoutMs).catch(() => ({}));
  const [models, config] = await Promise.all([
    ask("model/list", {}),
    ask("config/read", { includeLayers: false }),
  ]);
  return chooseModel(listOf(models["data"]), recordOf(config["config"]), turn);
}
