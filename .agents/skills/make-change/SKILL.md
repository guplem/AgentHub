---
name: make-change
description: Make any change to this repository, from a chat request or a GitHub issue - issue, branch, red-green TDD, sub-agent review and a merged PR, sized to the change. Use for every request to add, fix, change or remove code, docs or config, however small. With no input, pick the oldest open issue. Not for questions.
---

# Make a change

## Scope

Follow this skill for every change to this repository: code, tests, docs or config. This includes a request in the chat and a change of one word. Only the person can tell you to skip it.

## Size the work

- **A small change** touches one module and has no open decision, such as a text fix or a small bug. Skip steps 2 to 4. In step 6, start 1 review sub-agent. Skip step 7.
- **Any other change** follows every step.

Every change, small or not, gets an issue, its own branch, a failing test first when code changes, a commit, a PR and auto-merge.

## Spend little

Do the thinking and the checking yourself, and give the writing to sub-agents on cheaper models when the work is well defined. A top-tier sub-agent uses a strong general model of your own vendor, such as Claude Opus, not a special top model such as Claude Fable. A mid-tier sub-agent uses a mid-size model, such as Claude Sonnet.

## Pick the issue

- **An issue number or link:** implement that issue.
- **A request in the chat:** that request is the task. Find or create its issue with the `create-issue` skill, then continue.
- **No input:** take the oldest open issue that has none of the labels `waiting-for-human-check`, `auto-developing` and `requires-human-intervention`.

Add the `auto-developing` label to the issue, and assign the person. Do the same for the PR when you open it.

## Steps

0. **Create the issue branch.** Name it `<issue-number>-<short-name>`, such as `42-fix-login`. Create it from the default branch, and switch to it. When the session may push only to one named branch, use that branch.
1. **Understand the motivation.** Read `docs/product.md` and `AGENTS.md`. Find why the change is wanted and where it fits.
2. **Write a plan** in `docs/plans/<name>.md`. List each gap: a missing fact or an open decision. Push the plan as the first commit of a draft PR.
3. **Fill the gaps.** For each gap, start 2 sub-agents: 1 mid-tier and 1 top-tier. Each looks for an obvious answer: a rule in `AGENTS.md`, a decision in `docs/product.md`, a pattern in the code, or a solved case in Eva or Galaxy. Write the decisions in the plan.
4. **Stop and ask the person** when a gap that changes what they get has no clear answer. Write the answer in the plan.
5. **Implement** with red-green TDD. Make one commit for each feature or module. Follow the `write-commit` skill. Run `bun run check` before each push, and `bun run e2e` when a screen or a route changed.
6. **Review the work.** Start 3 sub-agents (2 mid-tier, 1 top-tier). Give them the diff and the issue, not your conclusions. Each looks for real errors, or for a clear mismatch with the issue, `docs/product.md`, the architecture or the rules. One of them judges the change as a non-technical user would meet it. Fix each finding that is valid.
7. **Review again.** Start 2 new sub-agents (1 mid-tier, 1 top-tier). Give them the findings that you rejected, with your reasons. They raise a rejected finding again only with new evidence. Fix each finding that is valid.
8. **Prepare the PR.** Delete the plan file, if you wrote one. Write what changed, why, and the effects, with `Closes #N`. Add the `waiting-for-human-check` label. Mark the PR as ready for review.
9. **Show a change to the interface.** When a screen looks different, capture it before and after, on a phone width and a desktop width, in the light and the dark theme, with example data: run `bun run capture --out <folder>` on `main` and on the issue branch (`--only <screen>` for the screens that changed). Add a new screen to `test/e2e/screens/`. Push the images to a branch `<issue-branch>-captures` made from `main` (GitHub refuses a PR from a branch with no shared history), open a PR from it and close that PR at once. Link each image by its commit in a "Before and after" table in the PR description. When no screen changes, say so in the description.
10. **Turn on auto-merge** with a merge commit. In a cloud session: `gh api -X PUT repos/{owner}/{repo}/pulls/{n}/ccr/auto_merge -f merge_method=merge`. Elsewhere: `gh pr merge <n> --auto --merge`. Update a branch that is behind `main` once before that. Never bypass the merge ruleset.
11. **Watch the PR until it merges or closes.** Do not end your work while the PR is open and has a problem that you can fix.
    - **A red check:** find the cause in the log and fix it. Treat a flaky test as a bug. Run a job again only when it stopped before its steps ran.
    - **A merge conflict:** merge the default branch into the PR branch, resolve, push.
    - **A review comment:** fix it and push. Ask the person first when the comment changes the scope.
12. **Clean up.** Remove the `auto-developing` label from the issue and the PR. Tell the person what merged and which version it will release.
