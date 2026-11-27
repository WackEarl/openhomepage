# Guidance for AI agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) before working on this repository, especially [Use of AI Tools](CONTRIBUTING.md#use-of-ai-tools). These rules apply to all agent-assisted work.

## Contribution boundaries

openhomepage welcomes AI-assisted work, including pull requests prepared or opened by an agent, when the change is tested and reviewed.

- Disclose AI assistance clearly in pull requests, issues, and comments. When handing work back to a human, identify what was generated or changed with AI assistance.
- Add or update tests for new or changed behavior, and update `docs/` when setup or user-facing behavior changes.
- Do not claim verification that did not happen. Summarize the checks you actually ran and their results.

## Ideas matter more than code

Homepage is simple by design. It is modular, and most changes — a new service widget, for example — are small and self-contained. There are already well over a hundred widgets that all follow the same shape, so producing another is easy, and an LLM makes it easier still.

That is exactly the problem. When writing the code is cheap, the scarce and valuable thing is a well-described idea that someone actually wants:

- The bottleneck is not only implementation. It is whether a feature is wanted, fits the project, and can be maintained.
- Help contributors describe the problem, their use case, the behavior they want, and who would benefit. An implementation is welcome when it includes tests; a short issue first is still useful for larger changes.
- For substantial new widgets or features, open an issue outlining the approach before or along with the pull request.

## Issue and security reports

- Before opening a support discussion or suggesting a new feature, search existing issues and discussions, including closed discussions. If the topic has already been covered, link the relevant thread and add any new observations there when possible.
- Issue reports should describe observed behavior, how to reproduce it, and the relevant logs. Analysis and suggested fixes are welcome when they are clearly labeled and based on something you actually ran or inspected.
- AI-assisted security reports must meet the requirements in [SECURITY.md](SECURITY.md#ai-assisted-reports). A human must reproduce a real Homepage code path, with realistic prerequisites and impact, before submission. Scanner output, affected dependency versions, or concerns without a demonstrated, reachable exploit do not meet this threshold. Disclose AI assistance and use the private reporting channel in [SECURITY.md](SECURITY.md#reporting-a-vulnerability).

## Working on changes

- Read the relevant code, tests, and documentation before editing. Follow the existing patterns — for widgets, mirror a comparable widget in `src/widgets/` rather than inventing a new shape.
- Keep changes focused on the requested work. Avoid unrelated refactoring, formatting, or dependency changes.
- Add or update tests for behavior changes. Do not weaken tests or checks to make a change pass.
- Update the docs in `docs/` when behavior or setup changes.
- Keep credentials and private config out of commits, fixtures, logs, and examples.

## Repository and validation

- `src/widgets/`: service widgets (one directory each).
- `src/components/`: shared React components.
- `src/pages/`: Next.js pages and API routes.
- `src/utils/`: shared logic (config loading, proxies, helpers).
- `docs/`: documentation published to [gethomepage.dev](https://gethomepage.dev).
- `config/`: example and schema config.

This is a Next.js app managed with `pnpm`. Common checks:

- `pnpm lint` — ESLint.
- `pnpm test` — Vitest.
- Pre-commit hooks handle formatting: run `pre-commit run --files <changed-files>` from the repository root.

See the [development documentation](https://gethomepage.dev/widgets/authoring/getting-started/) for setup and the [service widget guidelines](https://gethomepage.dev/widgets/authoring/getting-started/#service-widget-guidelines).

When handing work back or opening a pull request, summarize the changes, the checks you actually ran and their results, and any remaining uncertainty. Clearly state when a check could not be run; do not claim verification that did not happen.
