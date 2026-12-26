import { describe, expect, it } from 'vitest'
import { parseDiff } from '../src/parse'

describe('parseDiff', () => {
  it('keeps source indentation, hunk headings, and independent old and new line numbers', () => {
    const [file] = parseDiff([
      'diff --git a/src/app.ts b/src/app.ts',
      'index 5ad516b..feb124b 100644',
      '--- a/src/app.ts',
      '+++ b/src/app.ts',
      '@@ -2,3 +2,4 @@ fn',
      ' before',
      '-  old',
      '+  first',
      '+',
      ' after',
      '@@ -42 +43 @@',
      '-last',
      '\\ No newline at end of file',
      '+final',
      '\\ No newline at end of file',
    ].join('\r\n'))
    expect(file).toEqual({
      path: 'src/app.ts',
      status: 'modified',
      additions: 3,
      deletions: 2,
      lines: [
        { kind: 'hunk', text: '@@ -2,3 +2,4 @@ fn' },
        { kind: 'context', text: 'before', oldNo: 2, newNo: 2 },
        { kind: 'del', text: '  old', oldNo: 3 },
        { kind: 'add', text: '  first', newNo: 3 },
        { kind: 'add', text: '', newNo: 4 },
        { kind: 'context', text: 'after', oldNo: 4, newNo: 5 },
        { kind: 'hunk', text: '@@ -42 +43 @@' },
        { kind: 'del', text: 'last', oldNo: 42 },
        { kind: 'add', text: 'final', newNo: 43 },
      ],
    })
  })

  it('distinguishes adjacent standalone files from header-like source text', () => {
    const files = parseDiff([
      '--- /dev/null',
      '+++ b/new file\t2026-01-01',
      '@@ -0,0 +1 @@',
      '+contents',
      '--- a/old',
      '+++ /dev/null',
      '@@ -1 +0,0 @@',
      '-removed',
      '--- docs',
      '+++ docs',
      '@@ -1 +1 @@',
      '--- a/markdown',
      '+++ b/markdown',
    ].join('\n'))
    expect(files).toMatchObject([
      { path: 'new file', status: 'added', additions: 1, deletions: 0 },
      { path: 'old', status: 'deleted', additions: 0, deletions: 1 },
      { path: 'docs', status: 'modified', additions: 1, deletions: 1 },
    ])
    expect(files[2].lines[1].text).toBe('-- a/markdown')
  })

  it('reads UTF-8 octal escapes in renames and preserves paths with spaces', () => {
    const files = parseDiff([
      'diff --git a/old name "b/caf\\303\\251 name"',
      'similarity index 100%',
      'rename from old name',
      'rename to "caf\\303\\251 name"',
      'diff --git a/empty file b/empty file',
      'new file mode 100644',
      'index 0000000..e69de29',
      'diff --git a/script b/script',
      'old mode 100644',
      'new mode 100755',
    ].join('\n'))
    expect(files).toMatchObject([
      { path: 'café name', oldPath: 'old name', status: 'renamed', lines: [] },
      { path: 'empty file', status: 'added', lines: [] },
      { path: 'script', status: 'modified', lines: [{ kind: 'hunk', text: 'Mode 100644 → 100755' }] },
    ])
  })

  it('recognizes binary changes and excludes binary patch data', () => {
    const files = parseDiff([
      'diff --git a/old.png b/old.png',
      'Binary files a/old.png and b/old.png differ',
      'diff --git a/new.png b/new.png',
      'new file mode 100644',
      'GIT binary patch',
      'literal 32',
      'hcmZQzU|?Vb',
      '',
      'diff --git a/main b/main',
      'deleted file mode 100644',
    ].join('\n'))
    expect(files).toMatchObject([
      { path: 'old.png', status: 'binary', lines: [] },
      { path: 'new.png', status: 'binary', lines: [] },
      { path: 'main', status: 'deleted' },
    ])
  })

  it('preserves copy metadata when a hunk follows and handles ambiguous path separators', () => {
    const files = parseDiff([
      'diff --git a/first b/second',
      'similarity index 80%',
      'copy from first',
      'copy to second',
      '--- a/first',
      '+++ b/second',
      '@@ -1 +1 @@',
      '-first',
      '+second',
      'diff --git a/a b/name b/a b/name',
      'new file mode 100644',
    ].join('\n'))
    expect(files).toMatchObject([
      { path: 'second', oldPath: 'first', status: 'added', additions: 1, deletions: 1 },
      { path: 'a b/name', status: 'added' },
    ])
  })

  it('rejects duplicate review targets', () => {
    const patch = '--- a/foo\n+++ b/foo\n@@ -1 +1 @@\n-old\n+new\n'
    expect(() => parseDiff(patch + patch)).toThrow(/same file/)
  })

  it.each([
    '',
    '+added text',
    'diff --git a/file b/file',
    'diff --git a/file b/file\nnew file mode 100644\n--- /dev/null\n+++ b/file',
    '--- file\n+++ file\n@@ invalid @@\n-new\n+old',
    '--- file\n+++ file\n@@ -1,3 +1,3 @@\n-new\n+old\n',
    '--- file\n+++ file\n@@ -1 +1 @@\n-new\n+old\n+extra',
    '--- file\n+++ file\n@@ -1 +1 @@\n text',
    '--- file\n+++ file\n@@ -1 +1 @@\n-old\n+new\0',
  ])('rejects empty, malformed, or incomplete input %#', (diff) => {
    expect(() => parseDiff(diff)).toThrow()
  })

  it('limits the total UTF-8 byte size and file count inclusively', () => {
    const header = '--- /dev/null\n+++ b/text\n@@ -0,0 +1 @@\n+'
    const maxSize = header + 'é'.repeat(100) + 'x'.repeat(1024 * 1024 - header.length - 200)
    expect(parseDiff(maxSize)).toHaveLength(1)
    expect(() => parseDiff(maxSize + 'x')).toThrow(/1 MiB/)
    const batch = Array.from({ length: 201 }, (_, i) => '--- /dev/null\n+++ b/' + i + '\n@@ -0,0 +1 @@\n+ok\n')
    expect(parseDiff(batch.slice(0, 200).join(''))).toHaveLength(200)
    expect(() => parseDiff(batch.join(''))).toThrow(/200 files/)
  })
})
