# Dispatch · Beyond the Terminal

A browser workspace where people plan work with AI coding agents and review client changes. This React and TypeScript demo runs independently of the supplier dashboard in `web/` and the Python backend.

## Run locally

Use Node.js 22.12 or later and pnpm. From the repository root, run

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL Vite prints. The frontend needs no API keys or backend services.

## Try a review

1. On the project board, select a teammate or agent to filter their tasks. Create a task, assign it and drag it to another stage.
2. Open **Preview** to inspect the sample client site. Compare versions 2 and 3, then use the comment tool to pin feedback to the page.
3. Approve version 3 and return to the board. The homepage review card moves to **Done**. Open **Activity** to see the history.
4. Choose **Beyond the Terminal → Reset demo** to restore the initial board.

## Build and test

- `pnpm build` type-checks the app and creates both the production site in `dist/` and a standalone `Dispatch.html` that opens directly in Chrome.
- `pnpm test:ui` uses installed Chrome to test the standalone build. To test changes across two tabs, start the dev server and set `TEST_URL` to its URL before running the tests.

## Demo scope

Tasks, chat, pinned comments and reviews persist in local storage. Tabs on the same origin share changes. The offline file and dev server have separate storage. Attachments store only their filenames.

Teammates, agent progress, build checks and website versions are sample data. The prototype does not execute AI agents, publish a site, authenticate users or synchronize across devices.

Initial tasks live in `src/tasks.ts`. See [the image prompts](ARTWORK.md) for the demo artwork.
