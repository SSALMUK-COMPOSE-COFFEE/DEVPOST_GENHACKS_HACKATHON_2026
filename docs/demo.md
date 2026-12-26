# AgentTrace in three minutes

Start with **Sample trace** in a fresh tab. The fictional invoice app has five changed files, 40 additions and three deletions. No account or repository connection is needed.

## 0:00–0:25 · Set the question

Read the task aloud. “Add CSV export for invoices. If the new button works, what else should we check before merging?”

Point to the two flagged files. Ask the audience to predict why a CSV export touches a permissions check and the CI workflow.

## 0:25–1:00 · Follow the feature

Select `Invoices.tsx` on the **Impact map**. Choose **View diff** and find the two export buttons. Use **Related files** to follow the import to `csv.ts`, then open `csv.test.ts`. Show the test with a comma and quotation marks in the customer name. Choose **Mark reviewed**.

“Someone wrote a useful test. Will it actually run?”

## 1:00–1:40 · Check who gains access

Open `permissions.ts` at line 4. The new check accepts members as well as admins. Return to `Invoices.tsx` and show the shared `canExport(role)` guard.

“The change also exposes the existing PDF button to members. Did we mean to change that policy?” Leave the permissions file unchecked.

## 1:40–2:10 · Check what CI runs

Open `ci.yml` at line 12. The workflow replaces `npm test` with a message and keeps the build step.

“This job could pass without running our new test. I'd ask the agent to restore the test command and preserve the existing export permissions.”

## 2:10–2:35 · Hand off the review

Choose **Export report** and open `agenttrace-review.md`. Point to the checked test file, unchecked permissions file and line references. Checkmarks record which files a person examined. They do not resolve findings.

## 2:35–3:00 · Show the next review

Choose **New trace**. Show **Original task**, the Git command and the patch input. Type `` Only change `src/lib/csv.ts` `` to illustrate how to restrict the expected scope.

“AgentTrace checks the supplied patch in this browser. Rules highlight lines worth reading. The reviewer decides which changes belong in the task.”
