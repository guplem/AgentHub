// The empty memory of the assistant. Each file says in one line what it holds.
export const memory = {
  "memory/index.md": `# Index of my memory

I read this first. One line for each file: what it holds.

- [about-me.md](about-me.md): the person, their life and what matters to them.
- [people.md](people.md): the people in their life.
- [projects.md](projects.md): what they are working on or dealing with.
- [tasks.md](tasks.md): what is pending, with its day.
- [preferences.md](preferences.md): how they like things, and their lasting rules.
- [journal.md](journal.md): what happened, by date.
- \`panel.json\`: what the home page shows now.
`,
  "memory/about-me.md": `# About me

_Who the person is: name, birthday, home, languages, work or studies, routines, what matters to them._
`,
  "memory/people.md": `# People

_The people in the person's life. A heading for each one: who they are, birthday, tastes, what to remember._
`,
  "memory/projects.md": `# Projects

_What the person is working on or dealing with. A heading for each one: the goal, where it stands, the next step._
`,
  "memory/tasks.md": `# Tasks

_What is pending. One line for each thing, with its day when it has one._

## To do

## Waiting for a reply
`,
  "memory/preferences.md": `# Preferences

_How the person likes things, and the rules that they gave me with words such as "always" or "never"._
`,
  "memory/journal.md": `# Journal

_What happened and what was decided, by date. The newest day goes first._
`,
} as const;
