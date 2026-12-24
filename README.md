# Agent Hub

Agent Hub lets a person with no technical background manage their own AI agents, from the computer or from the phone.

**[See what it does and install it on the website](https://triunitystudios.com/AgentHub/)**, in English, Español and Català.

![Agent Hub on a computer and on two phones: a chat with an agent that helps a teacher, the list of agents, and the panel of a gym agent](docs/images/hero.webp)

An agent is a folder on your computer. The folder holds what the agent is (`AGENTS.md`), what it remembers (`memory/`), what it knows how to do (`skills/`) and what it has made (`exports/`). Agent Hub runs on that computer, shows your agents in a web page, and lets you chat with each one from any device.

> **Status: early.** The parts below are built, and new versions come often. Tell us what breaks in the [issues](https://github.com/guplem/AgentHub/issues).

## Install

Never used PowerShell or the Terminal? [Follow the step-by-step guide first](docs/install/en.md). Also in [Español](docs/install/es.md) and [Català](docs/install/ca.md).

On Windows, open PowerShell and paste this line:

```
irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
```

**Mac, in testing.** Automatic tests ran it on real Macs, but no person has tried it on one yet. It needs macOS 13 or newer, with an Apple chip or an Intel one. Open the Terminal and paste this line:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

The guide has [a part for a Mac](docs/install/en.md#mac-in-testing), with pictures.

On Linux, open a terminal and paste this line:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

## How it looks

| | | |
|---|---|---|
| ![The setup, at the step where you choose what your first agent does](docs/images/setup.webp) | ![A chat where the agent asks to save a file outside its folder](docs/images/chat.webp) | ![The panel of an agent, with the next lessons of a class](docs/images/panel.webp) |
| The setup guides you, one step at a time. | An agent asks before it acts outside its folder. | Each agent can have a panel with what matters now. |

## What it does

- Create an agent, or add a folder you already have.
- Chat with each agent, with Claude, ChatGPT, Antigravity or Pi as the AI behind it.
- Use your agents from your phone while the computer stays on at home.
- Show each agent's own panel, its files and its procedures.
- Keep backups of your agents in the folders you choose, and in a private GitHub repository.
- Share one computer between several people: each one has a profile with their own agents, chats and phone.
- Update itself.

The full description is in [docs/product.md](docs/product.md).

## For contributors

Read [AGENTS.md](AGENTS.md). Every change goes through a pull request that merges by itself when the checks pass.

## License

MIT. See [LICENSE](LICENSE).
