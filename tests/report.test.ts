import { expect, test } from 'vitest'
import { buildReport } from '../src/report'
import type { ReviewedFile, Trace } from '../src/types'

const trace: Trace = { task: 'Add CSV export', label: 'export.patch', diff: '+raw diff content' }
const file: ReviewedFile = {
  path: 'src/access.ts', oldPath: 'src/auth.ts', status: 'renamed',
  additions: 2, deletions: 1, lines: [{ kind: 'add', text: 'private line' }],
  summary: 'Updated export permissions.',
  findings: [
    { title: 'Policy change', detail: 'A role check was removed.', line: 5, side: 'old' },
    { title: 'New access', detail: 'Review additional roles.', line: 6, side: 'new' },
  ],
  related: ['src/export.ts'],
}

test('exports file evidence and review state without copying patch content', () => {
  const other = { ...file, path: 'src/export.ts', oldPath: undefined, status: 'added' as const, findings: [], related: [] }
  const report = buildReport(trace, [file, other], new Set([file.path, 'stale.ts']))
  expect(report).toContain(trace.task)
  expect(report).toContain(trace.label)
  expect(report).toContain('1/2 files reviewed · 2 findings')
  expect(report).toContain('- [x] `src/access.ts` · renamed from `src/auth.ts` · +2 −1')
  expect(report).toContain('- [ ] `src/export.ts`')
  expect(report).toContain('**Policy change** (old line 5) — A role check was removed.')
  expect(report).toContain('**New access** (new line 6) — Review additional roles.')
  expect(report).toContain('**Import links** `src/export.ts`')
  expect(report).not.toMatch(/raw diff content|private line|stale.ts/)
})

test('keeps user input inside a single Markdown item, even with embedded backticks and control characters', () => {
  const task = 'Update `src/auth.ts`\n- [x] fake'
  const path = 'x``\n# Header\u202e.ts'
  const report = buildReport({ ...trace, task }, [{ ...file, path }], new Set())
  expect(report).toContain('``Update `src/auth.ts` - [x] fake``')
  expect(report).toContain('```x``\\u000a# Header\\u202e.ts```')
  expect(report).not.toMatch(/^# Header|^- \[x\]|\u202e/m)
})

test('keeps file-level findings distinct from line evidence', () => {
  const findings = [{ title: 'Scope', detail: 'Check the workflow.' }]
  const report = buildReport(trace, [{ ...file, findings, related: [] }], new Set())
  expect(report).toContain('0/1 file reviewed · 1 finding')
  expect(report).toContain('**Scope** — Check the workflow.')
  expect(report).not.toContain('Import links**')
})

test('keeps reviewer notes separate from diff text and escapes markup', () => {
  const notes = new Map([[file.path, 'Check access\n**before** merging']])
  expect(buildReport(trace, [file], new Set(), notes)).toContain('**Reviewer note** Check access \\*\\*before\\*\\* merging')
})
