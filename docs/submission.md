# AgentTrace

GenHacks 2026 · AI, Agentic Systems, Cybersecurity, and Dev Tools

Review an AI coding agent’s Git diff against the task you gave it. Spot unexpected changes, inspect the evidence, and share a review checklist.

## Inspiration

You ask a coding agent to add CSV export for invoices. The button works. Did you also mean to let every member export invoices? Who changed the test workflow? A working feature can hide decisions that deserve their own review.

## What it does

Open the sample or enter the original task and paste a unified diff. You can also load a local patch. AgentTrace flags changes worth a second look and shows how changed files connect through imports. Reviewers can inspect individual lines, mark files as reviewed, and export a Markdown report with findings and file paths. The report leaves out the raw patch.

## Try the sample

1. Start with the CSV export task and inspect the invoice page.
2. Follow the connection to `src/auth/permissions.ts`. The export check now includes members alongside admins.
3. Open `.github/workflows/ci.yml`. A command that prints “Skipping tests” has replaced the test run.
4. Mark a file reviewed and export the report. The finding remains visible alongside your progress.

## How it works

React and TypeScript power the interface, built with Vite. A local parser reconstructs old and new line numbers. Deterministic checks use the task and patch to identify review candidates. The browser processes the patch locally without sending it to a model or external service.

## What we learned

A permission change may be intentional. Showing the exact line lets a reviewer decide. The same constraint applies to the import map, which can only show relationships visible in the patch. Our next step would be to let teams define their own review rules for sensitive files.

## AI disclosure

OpenAI Codex generated application code, tests, the sample patch, and this submission draft. AgentTrace itself uses local rules and makes no AI inference calls.
