# AgentTrace · Devpost submission fields

## Project name

AgentTrace

## Elevator pitch

Check an AI coding agent’s Git diff against your original task. Flag unexpected edits and share the exact lines.

## Hackathon

GenHacks 2026

## Track

AI, Agentic Systems, Cybersecurity, and Dev Tools

## Built with

React, TypeScript, Vite, Lucide, Vitest, Python, Playwright, Git

## Try it out

https://agenttrace.ssalhub.xyz

## Project story

```markdown
## Inspiration

“Add CSV export for invoices.” A coding agent adds the button, writes the formatter, and even includes tests. So why can regular members suddenly see the PDF export button? And will the new tests ever run?

We built AgentTrace around those two questions. Both answers are in a five-file patch, several clicks away from the feature a developer would naturally check first.

## What it does

Paste your original task and a Git diff, or open a local patch. AgentTrace maps imports between changed files and flags edits worth a closer look. You can inspect the exact lines, leave a question on each file, and export a Markdown checklist with your notes and the evidence. The raw patch stays out of the report.

## How we built it

We built the browser app with React, TypeScript, Vite, Lucide icons and locally hosted Inter and IBM Plex Mono fonts. Docker and Nginx serve the static build. A unified diff parser tracks old and new line numbers. Local rules compare task words and explicit paths with filenames, changed lines, and nearby imports. Separate checks look for changes to permissions, test execution, and sensitive configuration. Vitest covers the parser, rules, and report. Playwright exercises the review flow on desktop and mobile screen sizes.

## Challenges we ran into

A CSV formatter can belong to an invoice feature without mentioning invoices anywhere. Following a visible import helps connect those files. But a shared permissions check can also be closely related and still deserve scrutiny. We kept the permission warning independent of the task match.

## Accomplishments that we’re proud of

The sample turns two flags into questions a reviewer can send back to the author.

- **Who should see the existing PDF button?** Line 4 of `permissions.ts` adds members to the check that guards both export buttons in `Invoices.tsx`.
- **Where will the CSV tests run?** Line 12 of `ci.yml` replaces `npm test` with a message that says “Skipping tests.”

Try changing the task to `` Only change `src/lib/csv.ts` `` and select **Recheck task**. Four files now fall outside the requested scope. Your notes and review marks stay in place.

## What we learned

Reading a change and approving it are separate decisions. Marking a file reviewed keeps its findings in the report. The map shows only imports visible in the supplied patch, and local rules can miss issues. The reviewer still needs to check the policy and the actual CI results.

## What’s next for AgentTrace

We want teams to be able to name their own sensitive files and define which changes deserve a second reviewer. We also want to test the rules on real pull requests and measure which warnings developers find useful.

## AI and production tools

OpenAI Codex assisted with planning and generated application code, tests, the fictional sample patch, and submission materials. We used OpenAI Sound for synthetic demo narration and FFmpeg for video editing. AgentTrace analyzes patches locally in browser memory, without running submitted code or sending it to an AI service.
```

## AI disclosure

OpenAI Codex assisted with planning and generated application code, tests, the fictional sample patch, and submission materials. We used OpenAI Sound for synthetic demo narration and FFmpeg for video editing. AgentTrace analyzes patches locally in browser memory, without running submitted code or sending it to an AI service.

## Demo description

Follow a five-file invoice export patch from the new CSV button to a shared permissions check and a skipped CI test run. Add a reviewer note, export the findings as Markdown, and see where to import your own patch.

## Gallery caption

The invoice export patch changes five files. AgentTrace flags a broader role check and a skipped test run. The reviewer can follow the import links and inspect the exact changes.
