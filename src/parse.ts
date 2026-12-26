import type { Change } from './types'

const maxBytes = 1024 * 1024
const maxFiles = 200
const escapes: Record<string, string> = {
  a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', '"': '"', '\\': '\\',
}

function invalid(index: number): never {
  throw new Error('Incomplete or invalid unified diff near line ' + (index + 1) + '. Include the full file headers and hunks.')
}

function pathName(value: string, index: number) {
  const name = value.split('\t', 1)[0]
  if (!name.trim()) invalid(index)
  if (!name.startsWith('"')) return name
  if (!name.endsWith('"') || name.length <= 2) invalid(index)
  return name.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\(.)/g, (match, char) => {
    if (char) return escapes[char] ?? match
    const bytes = match.split('\\').slice(1).map((part) => parseInt(part, 8))
    return new TextDecoder().decode(Uint8Array.from(bytes))
  })
}

function gitPaths(value: string, index: number) {
  const middle = Math.floor(value.length / 2)
  const old = value.slice(0, middle)
  const next = value.slice(middle + 1)
  if (value[middle] === ' ' && (old === next || (old.startsWith('a/') && next === 'b/' + old.slice(2)))) {
    return [old, next]
  }
  const pair = /^(.+?) ("?b\/.+)$/.exec(value) ?? /^(\S+) (.+)$/.exec(value)
  if (!pair) invalid(index)
  return pair.slice(1)
}

function paths(old: string, next: string, index: number): Pick<Change, 'path' | 'status' | 'oldPath'> {
  let before = pathName(old, index)
  let after = pathName(next, index)
  if ((before.startsWith('a/') || before === '/dev/null') && (after.startsWith('b/') || after === '/dev/null')) {
    before = before.replace(/^a\//, '')
    after = after.replace(/^b\//, '')
  }
  if (!before || !after || (before === '/dev/null' && after === '/dev/null')) invalid(index)
  if (before === '/dev/null') return { path: after, status: 'added' }
  if (after === '/dev/null') return { path: before, status: 'deleted' }
  if (before !== after) return { path: after, oldPath: before, status: 'renamed' }
  return { path: after, status: 'modified' }
}

function readHunk(rows: string[], index: number, file: Change) {
  const header = rows[index]
  const range = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(header)
  if (!range) invalid(index)
  let oldNo = Number(range[1])
  let newNo = Number(range[3])
  const oldEnd = oldNo + Number(range[2] ?? 1)
  const newEnd = newNo + Number(range[4] ?? 1)
  if (!Number.isSafeInteger(oldEnd) || !Number.isSafeInteger(newEnd)
    || (!oldNo && oldEnd) || (!newNo && newEnd)) invalid(index)

  const edits = file.additions + file.deletions
  file.lines.push({ kind: 'hunk', text: header })
  while (oldNo < oldEnd || newNo < newEnd) {
    const row = rows[++index]
    if (row === undefined || (row === '' && index === rows.length - 1)) invalid(index)
    if (row.startsWith('\\ ')) continue
    const text = row.slice(1)
    if (row[0] === '+') {
      file.lines.push({ kind: 'add', text, newNo: newNo++ })
      file.additions++
    } else if (row[0] === '-') {
      file.lines.push({ kind: 'del', text, oldNo: oldNo++ })
      file.deletions++
    } else if (row[0] === ' ' || row === '') {
      file.lines.push({ kind: 'context', text, oldNo: oldNo++, newNo: newNo++ })
    } else invalid(index)
    if (oldNo > oldEnd || newNo > newEnd) invalid(index)
  }
  if (file.additions + file.deletions === edits) invalid(index)
  return index
}

export function parseDiff(diff: string): Change[] {
  if (diff.length > maxBytes || new TextEncoder().encode(diff).length > maxBytes) {
    throw new Error('This diff exceeds 1 MiB. Try a smaller selection of files.')
  }
  if (diff.includes('\0')) throw new Error('Choose a unified diff saved as UTF-8 text.')
  const rows = diff.replace(/^\uFEFF/, '').split(/\r?\n/)
  const files: Change[] = []
  const seen = new Set<string>()
  let file: Change | undefined
  let hasHeaders = false
  let hasChanges = false
  let mode = ''

  function finish(index: number) {
    if (!file) return
    if ((!hasChanges || hasHeaders) && !file.additions && !file.deletions) invalid(index)
    if (seen.has(file.path)) {
      throw new Error('The same file appears more than once. Import a single diff or review each patch separately.')
    }
    seen.add(file.path)
    files.push(file)
  }

  function start(old: string, next: string, index: number): Change {
    finish(index)
    if (files.length >= maxFiles) throw new Error('Review up to 200 files at once. Split this diff into smaller groups.')
    hasHeaders = false
    hasChanges = false
    mode = ''
    return { ...paths(old, next, index), additions: 0, deletions: 0, lines: [] }
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    if (row.startsWith('diff --git ')) {
      const [old, next] = gitPaths(row.slice(11), i)
      file = start(old, next, i)
    } else if (row.startsWith('--- ') && rows[i + 1]?.startsWith('+++ ')) {
      const old = row.slice(4)
      const next = rows[i + 1].slice(4)
      if (!file || hasHeaders || file.additions || file.deletions || file.status === 'binary') {
        file = start(old, next, i)
      } else {
        const info = paths(old, next, i)
        if (file.status === 'added' && info.oldPath) info.status = 'added'
        file = { ...info, additions: 0, deletions: 0, lines: file.lines }
      }
      hasHeaders = true
      i++
    } else if (row.startsWith('@@')) {
      if (!file) invalid(i)
      i = readHunk(rows, i, file)
    } else if (!file) {
      continue
    } else if (/^(new file|deleted file) mode [0-7]+$/.test(row)) {
      file.status = row.startsWith('new') ? 'added' : 'deleted'
      hasChanges = true
    } else if (/^old mode [0-7]+$/.test(row)) {
      mode = row.slice(9)
    } else if (/^new mode [0-7]+$/.test(row) && mode) {
      file.lines.push({ kind: 'hunk', text: 'Mode ' + mode + ' → ' + row.slice(9) })
      hasChanges = true
    } else if (row.startsWith('rename from ') || row.startsWith('copy from ')) {
      file.oldPath = pathName(row.slice(row.indexOf('from ') + 5), i)
    } else if (row.startsWith('rename to ') || row.startsWith('copy to ')) {
      file.path = pathName(row.slice(row.indexOf('to ') + 3), i)
      file.status = row.startsWith('rename') ? 'renamed' : 'added'
      hasChanges = true
    } else if (row === 'GIT binary patch' || /^Binary files .+ differ$/.test(row)) {
      file.status = 'binary'
      hasChanges = true
      if (row === 'GIT binary patch') {
        while (i + 1 < rows.length && !rows[i + 1].startsWith('diff --git ')) i++
      }
    } else if (/^[+-]/.test(row) && row !== '-- ') {
      invalid(i)
    }
  }

  finish(rows.length - 1)
  if (!files.length) throw new Error('No file changes found. Paste the full output of git diff or choose a patch file.')
  return files
}
