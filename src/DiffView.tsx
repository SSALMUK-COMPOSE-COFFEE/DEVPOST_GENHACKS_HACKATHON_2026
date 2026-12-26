import { memo, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, FileCode2, Flag, Square, SquareCheck } from 'lucide-react'
import type { ReviewedFile } from './types'
import './diff.css'

type DiffViewProps = {
  file: ReviewedFile
  reviewed: boolean
  onToggle: () => void
  onSelect: (path: string) => void
}

const tokens = /(\/\/.*|#.*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(import|export|default|from|function|const|let|var|type|interface|class|return|if|else|for|of|while|new|async|await|throw|def|in|as|true|false|null|undefined)\b|\b([\w$]+)(?=\()/g

function highlight(text: string) {
  if (text.length > 1000) return text
  const parts: ReactNode[] = []
  let offset = 0
  for (const match of text.matchAll(tokens)) {
    const color = match[1] ? 'comment' : match[2] ? 'string' : match[3] ? 'keyword' : 'function'
    parts.push(text.slice(offset, match.index), <span key={match.index} className={'dv-' + color}>{match[0]}</span>)
    offset = match.index + match[0].length
  }
  return parts.length ? [...parts, text.slice(offset)] : text
}

const pageSize = 200

const DiffLines = memo(function DiffLines({ file }: { file: ReviewedFile }) {
  const [page, setPage] = useState(0)
  const start = useRef<HTMLDivElement>(null)
  const pages = Math.ceil(file.lines.length / pageSize)
  const current = Math.min(page, pages - 1)
  const lines = file.lines.slice(current * pageSize, (current + 1) * pageSize)
  const digits = Math.max(3, ...lines.map(line => String(Math.max(line.oldNo ?? 0, line.newNo ?? 0)).length))
  const flags = useMemo(() => file.findings.flatMap(f => {
    if (f.line === undefined) return []
    const index = file.lines.findIndex(row => (f.side === 'old' ? row.oldNo : row.newNo) === f.line)
    return index < 0 ? [] : [{ index, finding: f }]
  }), [file])

  if (!pages) return <p className="dv-meta">
    {file.status === 'binary' ? 'Binary file. No text preview available.' : 'No text changes.'}
  </p>

  function move(next: number, index?: number) {
    setPage(next)
    requestAnimationFrame(() => {
      if (index === undefined) start.current?.scrollIntoView({ block: 'start' })
      else start.current?.querySelector(`[data-row="${index}"]`)?.scrollIntoView({ block: 'center' })
    })
  }

  const pager = pages > 1 && <div className="dv-pager">
    <button type="button" disabled={!current} onClick={() => move(current - 1)} aria-label="Previous diff page"><ChevronLeft size={16} /></button>
    Page {current + 1} of {pages}
    <button type="button" disabled={current === pages - 1} onClick={() => move(current + 1)} aria-label="Next diff page"><ChevronRight size={16} /></button>
    {flags.map(({ index, finding }, i) => <button type="button" key={i} title={finding.title}
      aria-label={`Jump to ${finding.title} on line ${finding.line}`} onClick={() => move(Math.floor(index / pageSize), index)}>
      <Flag size={13} aria-hidden />{finding.side === 'old' ? '−' : '+'}{finding.line}
    </button>)}
  </div>

  return <div ref={start} className="dv-code" style={{ '--dv-digits': digits + 'ch' } as CSSProperties}>
    {pager}
    {lines.map((line, i) => {
      if (line.kind === 'hunk') return <div className="dv-hunk" key={i}>{line.text}</div>
      const index = current * pageSize + i
      const matches = flags.filter(f => f.index === index)
      return <div key={i} data-row={index} className={`dv-row dv-${line.kind}${matches.length ? ' dv-flagged' : ''}`}>
        <span className="dv-number" title="Original line">{line.oldNo}</span>
        <span className="dv-number" title="Updated line">{line.newNo}</span>
        <span className="dv-mark">{line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}</span>
        <code>{highlight(line.text)}</code>
        {matches.map(({ finding }, j) => <span className="dv-flag" key={j} title={finding.detail}>
          <Flag size={13} aria-hidden />{finding.title}
        </span>)}
      </div>
    })}
    {pager}
  </div>
})

export function DiffView({ file, reviewed, onToggle, onSelect }: DiffViewProps) {
  const slash = file.path.lastIndexOf('/') + 1
  const Check = reviewed ? SquareCheck : Square
  return <section className="dv" aria-label="Unified diff">
    <header className="dv-header">
      <div className="dv-file">
        <FileCode2 size={17} aria-hidden />
        <h3><span>{file.path.slice(0, slash)}</span>{file.path.slice(slash)}</h3>
      </div>
      <span className="dv-counts">
        <span>+{file.additions}</span><span>−{file.deletions}</span>
      </span>
      <button className="dv-review" type="button" aria-pressed={reviewed} onClick={onToggle} title={reviewed ? 'Mark unreviewed' : 'Mark reviewed'}>
        <Check size={15} aria-hidden />{reviewed ? 'Reviewed' : 'Mark reviewed'}
      </button>
    </header>
    {file.oldPath && <p className="dv-meta">Previous path <code>{file.oldPath}</code></p>}
    <DiffLines key={file.path} file={file} />
    {!!file.related.length && <nav className="dv-related" aria-label="Related files">
      <span>Related files</span>
      {file.related.map(path => <button type="button" key={path} aria-label={'Open related file ' + path} onClick={() => onSelect(path)}>
        {path}<ArrowUpRight size={14} aria-hidden />
      </button>)}
    </nav>}
  </section>
}
