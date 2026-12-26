import type { ReviewedFile, Trace } from './types'

function singleLine(value: string): string {
  return value.replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/gu, char =>
    '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'),
  )
}

function literal(value: string): string {
  const text = singleLine(value)
  let size = 1
  for (const [ticks] of text.matchAll(/`+/g)) size = Math.max(size, ticks.length + 1)
  const fence = '`'.repeat(size)
  const padding = /^[` ]|[` ]$/.test(text) ? ' ' : ''
  return fence + padding + text + padding + fence
}

function prose(value: string): string {
  return singleLine(value).replace(/[\\`*_{}[\]<>#~!|]/g, '\\$&')
}

export function buildReport(trace: Trace, files: ReviewedFile[], reviewed: ReadonlySet<string>, notes: ReadonlyMap<string, string> = new Map()): string {
  const done = files.filter(file => reviewed.has(file.path)).length
  const findings = files.reduce((sum, file) => sum + file.findings.length, 0)
  const lines = [
    '# AgentTrace review',
    '',
    `**Task** ${literal(trace.task.replace(/\s+/g, ' ').trim())}`,
    '',
    `**Source** ${literal(trace.label)}`,
    '',
    `${done}/${files.length} ${files.length === 1 ? 'file' : 'files'} reviewed · ${findings} ${findings === 1 ? 'finding' : 'findings'}`,
    '',
    '## Changed files',
    '',
  ]

  for (const file of files) {
    const previous = file.oldPath && file.oldPath !== file.path ? ` from ${literal(file.oldPath)}` : ''
    const mark = reviewed.has(file.path) ? 'x' : ' '
    lines.push(`- [${mark}] ${literal(file.path)} · ${file.status}${previous} · +${file.additions} −${file.deletions}`)
    if (file.summary) lines.push(`  - ${prose(file.summary)}`)
    for (const finding of file.findings) {
      const location = finding.line == null ? '' : ` (${finding.side ?? 'new'} line ${finding.line})`
      lines.push(`  - **${prose(finding.title)}**${location} — ${prose(finding.detail)}`)
    }
    const note = notes.get(file.path)?.trim()
    if (note) lines.push('  - **Reviewer note** ' + prose(note.replace(/\s+/g, ' ')))
    if (file.related.length) lines.push(`  - **Import links** ${file.related.map(literal).join(', ')}`)
  }

  lines.push('', '_Import links reflect the supplied diff only. Checks can miss issues. Checkmarks record review progress._', '')
  return lines.join('\n')
}
