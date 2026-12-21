# Agent Hub

Agent Hub lets a person with no technical background manage their own AI agents, from the computer or from the phone.

An agent is a folder on your computer. The folder holds what the agent is (`AGENTS.md`), what it remembers (`memory/`), what it knows how to do (`skills/`) and what it has made (`exports/`). Agent Hub runs on that computer, shows your agents in a web page, and lets you chat with each one from any device.

> **Status: in development.** The base is built: the server, the web app with its style and three languages, a fake AI engine for tests, and signed releases. The features come next. There is nothing to install for everyday use yet; this page will hold the install command and a step-by-step guide with pictures.

## What it will do

- Create an agent, or add a folder you already have.
- Chat with each agent, with Claude, ChatGPT, Antigravity or Pi as the AI behind it.
- Use your agents from your phone while the computer stays on at home.
- Show each agent's own panel, its files and its skills.
- Keep backups of your agents in the folders you choose, and in GitHub.
- Update itself.

The full description is in [docs/product.md](docs/product.md).

## For contributors

Read [AGENTS.md](AGENTS.md). Every change goes through a pull request that merges by itself when the checks pass.

## License

MIT. See [LICENSE](LICENSE).
