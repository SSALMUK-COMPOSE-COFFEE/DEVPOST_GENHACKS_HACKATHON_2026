# AgentTrace

Review the changes an AI coding agent made against the task you gave it. Paste a Git diff, follow import links between changed files, and bring concrete line references to your code review.

![AgentTrace reviewing an invoice export patch](docs/agenttrace.png)

## Run locally

Use Node.js 22.12+ and npm. No API keys or database are required.

```sh
npm ci
npm run dev -- --port 5178
```

Open http://localhost:5178. The sample contains a sample CSV export implementation, a broader permission check and a skipped CI test step. Select a file to read its diff. Dashed lines show import links visible in the patch. Write a reviewer note under each diff. Mark files reviewed and download a Markdown report with **Export report**.

To try the scope check, edit the task with the pencil and enter **Only change `src/lib/csv.ts`**. Recheck the same diff. Four other files now have out-of-scope findings. Your existing review marks stay in place.

## Bring your own changes

Choose **New trace**, describe the task, then paste a unified diff or drop a UTF-8 `.patch` or `.diff` file. For example, run one of these in the repository being reviewed.

```sh
git diff --no-color HEAD
git diff --no-color main...HEAD > review.patch
```

The first command compares tracked work with HEAD, including staged edits. It omits untracked files. The second compares a branch with its merge base against main. Import a single patch up to 1 MiB with at most 200 files and unique target paths.

## How to read the result

- The parser reconstructs old and new line numbers. Binary files have limited metadata.
- Local rules compare words in the task with paths, changed text and nearby imports. English scope instructions such as “only” with explicit paths produce stricter checks. The analyzer also looks for edits to access checks, test execution and sensitive configuration.
- An import link can come from removed code or context. It says two changed files reference each other in the supplied patch, without proving runtime impact. Unchanged files and repository-wide references are invisible.
- Flags are review prompts. Rules may miss issues or raise false alarms. The app does not execute submitted code, verify tests, or establish authorship.
- The browser keeps traces in memory. Reloading or opening another trace clears review progress. The exported report includes the task, filenames, summaries, findings, notes and review state. It omits raw patch text. Check it before sharing.

## Verify and build

```sh
npm test
npm run build
npm run preview -- --port 4173
```

Serve the generated `dist/` directory at the site root. For browser regression tests, install Python Playwright and its Chromium browser, then run the following in another terminal.

```sh
BASE_URL=http://localhost:4173 python tests/e2e.py
```

## Project notes

[Product plan in Korean](docs/plan.md) · [Three-minute demo](docs/demo.md) · [Devpost draft and AI disclosure](docs/submission.md)

Built with React, TypeScript, Vite, Lucide, Inter and IBM Plex Mono. OpenAI Codex assisted with planning, implementation, tests and documentation. Analysis runs locally without a hosted model.

## Docker deployment

Run `docker compose up -d --build` and check `docker compose ps`. The production container serves static files at http://127.0.0.1:18147 with a health check. For HTTPS, use a reverse proxy on the host.

[66-second demo](docs/submission/agenttrace-demo.mp4) · [Example patch and exported review](docs/submission/example/)
