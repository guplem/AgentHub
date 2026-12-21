// The AskUserQuestion tool of every engine: its questions in the port's words, and the answers
// back in the tool's shape.
import type { EngineQuestion, QuestionAnswer } from "../../shared/engine-events.ts";

// The questions of the AskUserQuestion tool, in the port's words.
export function questionsOf(input: Record<string, unknown>): EngineQuestion[] {
  const raw = Array.isArray(input["questions"]) ? (input["questions"] as unknown[]) : [];
  return raw.flatMap((item): EngineQuestion[] => {
    if (typeof item !== "object" || item === null) return [];
    const entry = item as Record<string, unknown>;
    const options = Array.isArray(entry["options"]) ? (entry["options"] as unknown[]) : [];
    return [
      {
        question: typeof entry["question"] === "string" ? entry["question"] : "",
        header: typeof entry["header"] === "string" ? entry["header"] : "",
        multiSelect: entry["multiSelect"] === true,
        options: options.map((option) => {
          const value = (typeof option === "object" && option !== null ? option : {}) as Record<
            string,
            unknown
          >;
          return {
            label: typeof value["label"] === "string" ? value["label"] : "",
            description: typeof value["description"] === "string" ? value["description"] : "",
          };
        }),
      },
    ];
  });
}

// The tool's answers: each question's text, to the labels picked or the person's own words.
export function answersFor(
  questions: readonly EngineQuestion[],
  answers: readonly QuestionAnswer[],
): Record<string, string> {
  const result: Record<string, string> = {};
  questions.forEach((question, index) => {
    const answer = answers[index];
    if (answer === undefined) return;
    const own = answer.other?.trim() ?? "";
    result[question.question] =
      own !== "" ? own : answer.selected.map((picked) => question.options[picked]?.label ?? "").join(", ");
  });
  return result;
}
