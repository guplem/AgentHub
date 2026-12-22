// Example chats for `bun run demo`. All of it is invented. A chat that waits for the person or that
// runs needs a live turn: write "approval", "question" or "fail" in a message to the demo.
import type { Agent } from "../../../shared/agents.ts";
import type { Chat, ChatBlock, ChatTurn, TurnFailure } from "../../../shared/chats.ts";

interface DemoTurn {
  readonly says: string;
  readonly skill?: string;
  readonly steps?: readonly string[];
  readonly allowed?: string;
  readonly answer?: string;
  readonly files?: readonly string[];
  readonly failure?: TurnFailure;
}

interface DemoChat {
  readonly agent: string;
  readonly title: string;
  readonly hoursAgo: number;
  readonly unread?: boolean;
  readonly turns: readonly DemoTurn[];
}

const chats: readonly DemoChat[] = [
  {
    agent: "Class helper",
    title: "A Roman adventure for tomorrow",
    hoursAgo: 0.2,
    turns: [
      {
        says: "Prepare an exercise about the Roman Empire for tomorrow. Make it feel like an adventure.",
        skill: "create-exercise",
        steps: ["Read memory/class.md", "Read memory/topics.md", "Write to exports/A day in Rome.pdf"],
        answer:
          "Done. I made **A day in Rome**: six questions where each pupil is a merchant who crosses the city.\n\n- Bela and Sami get shorter texts.\n- Gus and Zoe have a bonus question at the end.\n\nThe answers are in a second file, only for you.",
        files: ["exports/A day in Rome.pdf", "exports/Rome quiz answers.md"],
      },
      {
        says: "Great! How long will it take them?",
        answer: "About **25 minutes**, plus 5 minutes to read the first page together.",
      },
    ],
  },
  {
    agent: "Class helper",
    title: "Correct the unit 3 exam",
    hoursAgo: 1,
    unread: true,
    turns: [
      {
        says: "Correct the unit 3 exam and save the marks.",
        skill: "correct-exam",
        steps: ["Read exports/Term 2 exam answers.pdf", "Write to exports/Term 2 marks.xlsx"],
        allowed: "Read Documents/School/Unit 3 exam.pdf",
        answer:
          "All 24 exams are marked. The average is **7.4**.\n\n| Pupil | Mark | To practise |\n| --- | --- | --- |\n| Aiden | 7.5 | Dates |\n| Bela | 6 | Reading the question twice |\n| Carlos | 9 | Nothing, well done |",
        files: ["exports/Term 2 marks.xlsx"],
      },
    ],
  },
  {
    agent: "Class helper",
    title: "Ideas for the spring trip",
    hoursAgo: 27,
    turns: [
      {
        says: "Give me three ideas for the spring trip. One day, not far.",
        answer:
          "1. **The science museum:** it has a room about water, and you teach the water cycle now.\n2. **The Roman ruins:** they fit your history topic.\n3. **A farm school:** they make bread, and everybody goes home with a loaf.",
      },
    ],
  },
  {
    agent: "Class helper",
    title: "Letter for the parents",
    hoursAgo: 75,
    turns: [
      {
        says: "Write a short letter for the parents about the meeting on Thursday.",
        steps: ["Read memory/class.md"],
        failure: { kind: "engine", detail: "The connection to the AI was lost." },
      },
    ],
  },
  {
    agent: "Gym routines",
    title: "Plan of week 12",
    hoursAgo: 4,
    turns: [
      {
        says: "",
        skill: "plan-week",
        steps: ["Read memory/progress.md", "Write to exports/Week 12 plan.md"],
        answer: "Your week is ready: legs on Monday, upper body on Wednesday, full body on Friday.",
        files: ["exports/Week 12 plan.md"],
      },
    ],
  },
  {
    agent: "Home recipes",
    title: "Dinner with lentils",
    hoursAgo: 30,
    turns: [
      {
        says: "I have lentils, carrots and one onion. What can I cook?",
        answer:
          "A **lentil stew**: 10 minutes of work, 35 minutes on the stove. Add a bay leaf if you have one.",
      },
    ],
  },
];

const hourMs = 60 * 60 * 1000;

function turnOf(demo: DemoTurn, id: string, at: string): ChatTurn {
  const blocks: ChatBlock[] = (demo.steps ?? []).map((summary, index) => ({
    t: "step",
    id: `step-${String(index)}`,
    summary,
    state: "done",
  }));
  if (demo.allowed !== undefined)
    blocks.push({
      t: "approval",
      id: "approval",
      summary: demo.allowed,
      actionKind: "read-outside",
      outcome: "allowed",
    });
  if (demo.answer !== undefined) blocks.push({ t: "text", id: "text-1", text: demo.answer });
  const skill = demo.skill ?? null;
  return {
    id,
    retryOf: null,
    messages: [
      {
        id: `${id}-message`,
        text: demo.says,
        files: [],
        skill: skill === null ? null : { name: skill, path: `skills/${skill}/SKILL.md` },
        at,
      },
    ],
    blocks,
    state: demo.failure === undefined ? "done" : "failed",
    failure: demo.failure ?? null,
    files: [...(demo.files ?? [])],
    startedAt: at,
    endedAt: at,
  };
}

export function demoChats(agents: readonly Agent[], now: Date): Chat[] {
  return chats.flatMap((demo, index): Chat[] => {
    const agent = agents.find((each) => each.name === demo.agent);
    if (agent === undefined) return [];
    const at = new Date(now.getTime() - demo.hoursAgo * hourMs).toISOString();
    const id = `demo-chat-${String(index + 1)}`;
    return [
      {
        id,
        agentId: agent.id,
        folder: agent.folder,
        title: demo.title,
        createdAt: at,
        lastActivityAt: at,
        engine: null,
        engineSessionId: null,
        turns: demo.turns.map((turn, place) => turnOf(turn, `${id}-${String(place + 1)}`, at)),
        queue: [],
        news: demo.turns.length,
        seen: demo.unread === true ? 0 : demo.turns.length,
      },
    ];
  });
}
