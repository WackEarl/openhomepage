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

## Upstream sync

The fork's `dev` branch is a clean mirror of upstream `dev`. `main` carries the fork's changes. Neither `main`, `dev` nor `wackearl/image` is ever pushed to directly: they only change through reviewed pull requests, and the sync script never pushes to them.

Run from a clean worktree:

    .wackearl/refresh-image-branch.sh

The script fetches upstream and the fork remote (pruning deleted remote branches), fast-forwards the local `dev` mirror to `upstream/dev`, creates `sync/upstream-<version>` from the fork's `main`, merges `upstream/dev` into it (keeping every commit and file already on `main`), and merges any still-unmerged branches listed in `.wackearl/image-branches`. If `package.json` conflicts only in a way that is resolved by taking the upstream version (and keeping other non-conflicting fork fields), the script does that automatically. Any other conflict aborts the merge and does not push. If the fork's `dev` is behind `upstream/dev`, it also prepares `sync/dev-<version>` (a fast-forward of the mirror); this is independent of whether `main` needs a sync PR.

The script does not push by default. To push the sync branches to the fork remote after a clean sync:

    PUSH=1 .wackearl/refresh-image-branch.sh

`PUSH=1` pushes only `sync/*` branches, with a plain (never forced) push, and then you open pull requests: `sync/upstream-<version>` into `main`, and `sync/dev-<version>` into `dev` if it was pushed. Do not merge them without explicit approval. The script refuses any branch name from `SYNC_BRANCH` / `DEV_SYNC_BRANCH` that is not `sync/*` (and valid as a git ref name), and refuses a `FORK_REMOTE` that points at the upstream repository.

`wackearl/image` is no longer updated by the script. After the `main` PR is merged, update it with a separate `main` -> `wackearl/image` PR if the image workflows should build from it (`.github/workflows/docker-publish-fork.yml` still triggers on both `main` and `wackearl/image`).

`REBUILD=1` is a destructive opt-in that rebuilds the sync branch from upstream `dev` and re-applies only the branches listed in `.wackearl/image-branches`. It drops fork commits that are not listed and is not the routine sync. The result is still only a `sync/*` branch for a PR; pushing it over an already published sync branch is rejected as a non-fast-forward.

The published image tags are `ghcr.io/wackearl/openhomepage:latest` and `ghcr.io/wackearl/openhomepage:v<version>`.

Script tests (no Node install required):

    bash .wackearl/tests/refresh-image-branch-test.sh
