// Example agents of the demo, part one: a class helper and a gym coach. All data is invented.
import { agentsFileText } from "./create.ts";
import { classPanel, gymPanel } from "./demo-panels.ts";
import type { DemoAgent } from "./demo-types.ts";
import { samplePdf, sampleXlsx } from "./sample-files.ts";

export function classHelper(): DemoAgent {
  const name = "Class helper";
  return {
    folder: "Class helper 4B",
    name,
    color: "blue",
    icon: "graduation-cap",
    engine: "claude-code",
    files: {
      "AGENTS.md": agentsFileText({
        name,
        purpose: "Help a teacher of a class of 10-year-olds prepare lessons and exercises.",
        language: "en",
      }),
      "CLAUDE.md": "@AGENTS.md\n",
      "memory/class.md": [
        "# Class 4B",
        "",
        "24 pupils, age 10. Room 12, mornings only.",
        "",
        "Pupils: Aiden, Bela, Carlos, Dana, Elio, Fatima, Gus, Hana, Ivo, Jada, Kofi, Lena,",
        "Milo, Nora, Omar, Pia, Quinn, Rosa, Sami, Tara, Uri, Vera, Wen, Zoe.",
        "",
        "- Bela and Sami read slowly. Give them short texts.",
        "- Gus and Zoe finish early. Keep a bonus question ready.",
        "- Parents' meeting is on the first Thursday of the month.",
        "",
      ].join("\n"),
      "memory/topics.md": [
        "# Topics this term",
        "",
        "- History: Ancient Rome (weeks 1 to 5)",
        "- Maths: fractions, then decimals",
        "- Science: the water cycle",
        "- Writing: a short story with a beginning, a middle and an end",
        "",
      ].join("\n"),
      "skills/create-exercise/SKILL.md": [
        "---",
        "name: create-exercise",
        "description: Makes a short exercise sheet for the class on a topic.",
        "---",
        "",
        "1. Ask which topic and how many questions.",
        "2. Read `memory/class.md` to match the level of the class.",
        "3. Write the questions, from easy to hard, with a bonus question at the end.",
        "4. Save the sheet in `exports/` and the answers in a second file.",
        "",
      ].join("\n"),
      "skills/correct-exam/SKILL.md": [
        "---",
        "name: correct-exam",
        "description: Corrects a set of exam answers and writes a mark and a comment for each pupil.",
        "---",
        "",
        "1. Ask for the exam and the answers of the pupils.",
        "2. Mark each answer. Half a point is allowed.",
        "3. Write one kind sentence for each pupil, with one thing to practise.",
        "4. Save the marks as a table in `exports/`.",
        "",
      ].join("\n"),
      "exports/A day in Rome.pdf": samplePdf("A day in Rome", [
        "Marcus wakes up before the sun.",
        "He eats bread and olives, then walks to the forum.",
        "In the forum he meets his friend Livia.",
        "Together they watch the traders and the speakers.",
        "At night the family eats dinner and tells stories.",
      ]),
      "exports/Rome quiz answers.md": [
        "# Rome quiz: answers",
        "",
        "1. The forum was the main square of the city.",
        "2. Latin was the language of the Romans.",
        "3. Roads, baths and aqueducts.",
        "4. Bonus: Rome has about 2,700 years of history.",
        "",
      ].join("\n"),
      "exports/Term 2 marks.xlsx": sampleXlsx("Marks", [
        ["Pupil", "Maths", "History", "Writing"],
        ["Aiden", 7.5, 8, 6.5],
        ["Bela", 6, 7, 8],
        ["Carlos", 9, 8.5, 7],
        ["Dana", 8, 9, 9.5],
        ["Elio", 5.5, 6, 7],
      ]),
      ...classPanel,
    },
  };
}

export function gymRoutines(): DemoAgent {
  const name = "Gym routines";
  return {
    folder: "Gym routines",
    name,
    color: "green",
    icon: "dumbbell",
    files: {
      "AGENTS.md": agentsFileText({
        name,
        purpose: "Plan my weekly gym sessions and track how my lifts improve.",
        language: "en",
      }),
      "CLAUDE.md": "@AGENTS.md\n",
      ...gymPanel,
      "memory/progress.md": [
        "# Progress",
        "",
        "- Squat: 70 kg for 5 reps (was 60 kg in October).",
        "- Bench press: 50 kg for 5 reps.",
        "- Deadlift: 85 kg for 3 reps.",
        "- Left knee is sensitive: no deep jumps.",
        "",
        "Goal: three sessions a week, 45 minutes each.",
        "",
      ].join("\n"),
      "skills/plan-week/SKILL.md": [
        "---",
        "name: plan-week",
        "description: Plans the three gym sessions of the next week.",
        "---",
        "",
        "1. Read `memory/progress.md` for the current weights.",
        "2. Ask how the last week felt and if anything hurts.",
        "3. Plan three sessions of 45 minutes: legs, upper body, full body.",
        "4. Raise one lift by 2.5 kg only when the last reps felt easy.",
        "5. Save the plan in `exports/`.",
        "",
      ].join("\n"),
      "exports/Week 12 plan.md": [
        "# Week 12 plan",
        "",
        "## Monday: legs",
        "- Squat 3 x 5 at 72.5 kg",
        "- Lunges 3 x 8",
        "- Plank 3 x 40 seconds",
        "",
        "## Wednesday: upper body",
        "- Bench press 3 x 5 at 50 kg",
        "- Rows 3 x 8",
        "- Shoulder press 3 x 8",
        "",
        "## Friday: full body",
        "- Deadlift 3 x 3 at 87.5 kg",
        "- Pull-ups 3 x 4",
        "- Walk 10 minutes to cool down",
        "",
      ].join("\n"),
      "exports/Lifts log.xlsx": sampleXlsx("Lifts", [
        ["Week", "Squat kg", "Bench kg", "Deadlift kg"],
        [9, 65, 47.5, 80],
        [10, 67.5, 47.5, 82.5],
        [11, 70, 50, 85],
        [12, 72.5, 50, 87.5],
      ]),
    },
  };
}
