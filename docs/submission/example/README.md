# Review an invoice export

The [task](task.txt) asks for CSV export. The [patch](invoice.diff) also changes who can export invoices and whether CI runs the tests.

1. In AgentTrace, choose **New trace**. Enter `Add CSV export for invoices` in **Original task**. Click **Choose file**, select `invoice.diff`, and click **Review changes**.
2. Open `src/auth/permissions.ts` at line 4. Members now pass the same check as admins. In `src/pages/Invoices.tsx`, the check guards both PDF and CSV export. Leave the permissions file unchecked until the team confirms the access policy.
3. Open **Files** and select `.github/workflows/ci.yml`. Line 12 replaces `npm test` with a log message. Enter `Restore npm test before merging.` in **Reviewer note** and click **Mark reviewed**.
4. Choose **Export report**. Compare the download with the [browser export](agenttrace-review.md). It shows one of five files reviewed and keeps both findings visible.
