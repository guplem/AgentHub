# Plan: the public site (#128)

## Shape

- `site/` holds everything. React draws each page to plain HTML when the site is built (`renderToStaticMarkup`); the browser gets no React, only one small script of ours.
- `site/config.ts`: the address, the repository, the links, the install lines. One place.
- `site/texts/<language>/*.ts`: the texts. `site/texts/index.ts` joins them with `defineMessages` of the app, so TypeScript refuses a missing key.
- `site/page/`: the sections, as components. `site/client/`: the script. `site/styles/`: the styles, on the tokens of the app.
- `site/build.ts`: writes the site to a folder. `--release <version>` or `--release none`; without it, it asks GitHub.

## Decisions

| Gap | Decision | Why |
|---|---|---|
| The address of each language | `en/`, `es/`, `ca/`; the root only picks | The switch is a plain link, and nothing is stored |
| The dark theme with no script | The build turns the dark block of `tokens.css` into a media query | The tokens stay in one file |
| The state of the release | Read at build; the site is built again when the Release workflow ends | No request from the visitor's browser |
| A deploy with Pages off | The job asks for the Pages settings first, and ends with a notice | The owner must switch it on by hand |
| No outside requests | A content policy in the page forbids them | The browser then enforces what the page promises |
| The pictures of the install guide | Read from `docs/install/pictures/`, with the words and colours replaced | One source, three languages, dark theme |
| Commit types | `docs(site)`, `ci`, `test` | The program does not change, so nothing is released |

## Claims, with their source

| Claim | Source |
|---|---|
| Runs on your computer, files stay in your folders | `docs/product.md`; the help page "privacy" |
| Never sees your password | the login of each engine runs in its own program |
| Asks before it changes something outside its folder | `src/server/engine/permissions.ts`; full trust and "do not ask again" turn it off, so the page says so |
| Copies each change, and keeps 14 days | `docs/product.md`, "Backups"; the person must pick a place first |
| Free, MIT | `LICENSE` |
| What the agent reads goes to the company of the AI | the help page "privacy" |
| ChatGPT needs a paid plan, Antigravity is free with a weekly limit | `src/web/features/engines/messages.ts` |
