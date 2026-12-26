# AgentTrace gallery

## [1. Map the changes](01-impact-map.png)

The agent changed five files to add CSV export for invoices. AgentTrace flags changes to the permissions check and the CI workflow.

## [2. Check who can export](02-permission-diff.png)

Line 4 lets members export invoices alongside administrators. Follow the link to the invoice page to see where the app uses this permission.

## [3. Record a fix before merging](03-ci-note.png)

The workflow replaces `npm test` with a log message. The reviewer asks to restore the test run so CI checks the new CSV tests. The exported report includes this note.

## [4. Start a local review](04-import-diff.png)

A reviewer limits the task to `src/ui/labels.ts` and pastes a patch that renames “Export” to “Export CSV.” AgentTrace checks the diff in the browser.
