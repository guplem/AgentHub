# Agent Hub

A local server with a web app that lets non-technical people manage folder-based AI agents and chat with them from any device. `docs/product.md` is the product brief: read it before any product decision.

## Who uses it

Teachers, physiotherapists, students: people who do not know computers or AI well. Every screen must be clear to them. Use few words, one step at a time, visible progress, and errors that say what to do next. Never show a technical term without need.

## Status

The repository holds only its setup: the rules, the skills and the checks. No application code exists yet. When you add the first code of an area, also add its section to this file.

## Rules

- **Every change follows the `make-change` skill**, however small: issue, branch, failing test first, pull request, review by sub-agents, auto-merge. Only the person can tell you to skip it.
- **Work test first (red-green).** Write a failing test, make it pass, then clean up. A bug fix starts with a test that reproduces the bug. Visual code with no logic is exempt: keep it thin and move logic into a module that a test can reach.
- **`bun run check` is the gate.** It must pass before every push. CI runs it as the `check` job, and `main` requires that job. Fix every failing check, also one that your change did not cause, in its own commit. Treat a flaky test as a bug.
- **Never push to `main`.** A ruleset refuses it. Never bypass the ruleset.
- **Write every commit title as a conventional commit.** Follow the `write-commit` skill. The titles will pick the release version.
- **Keep the code modular.** One folder per feature. A feature reaches another feature only through its public entry file. Put a type that crosses the wire in a shared schema.
- **Keep every file small enough to read in one sitting.** Split a file before it passes about 400 lines.
- **Never handle a person's AI credentials.** Start the vendor's own program (`claude`, `codex`, `agy`, `pi`) and let it use its own login.
- **Write every text that a person reads in three languages:** English, Spanish and Catalan. Never put such a text directly in a component.
- **Code that starts a process or touches a path must work on Windows and Linux.** Windows is the main system of the users.
- **Never capture or commit a person's real data.** Use example data.

## Writing

Write docs, issues, pull requests and commit messages in English, in short sentences with common words. Lead with the answer. Explain a term on first use. Do not use em dashes.

## Skills

The skills live in `.agents/skills/`. Each has a pointer file in `.claude/skills/` with the same name and description, because Claude Code finds skills only there. `test/repo/skills.test.ts` fails when the two folders differ. Edit a skill in `.agents/skills/`, and keep its pointer in step.

- `make-change`: the procedure for every change.
- `create-issue`: how to write an issue that an agent can implement.
- `write-commit`: commit shape and titles.

## GitHub

- Labels: `auto-developing` (an agent works on it now), `waiting-for-human-check` (an agent wrote it, no person checked it), `requires-human-intervention` (only a person can do the next step).
- The ruleset "Requirements for merge" on `main` requires a pull request, the `check` job, and no force push. It asks for zero approvals: the checks and the sub-agent reviews are the review. `.github/rulesets/requirements-for-merge.json` is its copy: change both together.
- Pull requests merge with a merge commit, through GitHub auto-merge.
- Three repository settings live only in GitHub, under Settings, General, Pull Requests. The owner set them by hand: only merge commits are allowed, auto-merge is allowed, and a merged branch is deleted. An agent session cannot change them or the ruleset. When one must change, give the owner the steps.

## Commands

`bun install`, `bun run check`, `bun test`.
