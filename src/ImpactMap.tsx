import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  Bot, Braces, FileCode2, FileText, FlaskConical, Minus, Plus,
  ShieldCheck, TriangleAlert, Workflow,
} from 'lucide-react'
import type { ReviewedFile } from './types'
import './map.css'

type Props = {
  files: ReviewedFile[]
  selected: string
  onSelect: (path: string) => void
}

const spacing = 64

function FileIcon({ path }: { path: string }) {
  const Icon = /(?:^|[./_-])(tests?|spec)(?:[./_-]|$)/i.test(path) ? FlaskConical
    : /(?:^|[./_-])(auth|permissions?|security)(?:[./_-]|$)/i.test(path) ? ShieldCheck
    : /\.ya?ml$/i.test(path) ? Workflow
    : /\.(?:ts|js|json)$/i.test(path) ? Braces
    : /\.(?:md|txt|csv)$/i.test(path) ? FileText
    : FileCode2
  return <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
}

function importPairs(files: ReviewedFile[]) {
  const indices = new Map(files.map(({ path }, index) => [path, index]))
  return files.flatMap(({ related }, index) => related.flatMap(path => {
    const other = indices.get(path)
    return other !== undefined && other > index ? [[index, other] as const] : []
  }))
}

export function ImpactMap({ files, selected, onSelect }: Props) {
  const id = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(100)
  const active = files.findIndex(file => file.path === selected)
  const extent = Math.max(1, spacing * (files.length - 1))
  const pairs = importPairs(files)
  const tall = files.length > 5 && (extent + 48) * (zoom / 100) > 340

  useLayoutEffect(() => {
    const container = viewport.current
    const node = container?.querySelector('[aria-pressed="true"]')
    if (!node || !container) return
    const bounds = container.getBoundingClientRect()
    const card = node.getBoundingClientRect()
    const bottom = card.left < bounds.left + 115 ? 52 : 14
    const dy = Math.min(0, card.top - bounds.top - 14) + Math.max(0, card.bottom - bounds.bottom + bottom)
    const dx = Math.min(0, card.left - bounds.left - 14) + Math.max(0, card.right - bounds.right + 14)
    container.scrollBy(dx, dy)
  }, [active, zoom, files.length])

  if (!files.length) return <div className="impact-map impact-empty">No files to display</div>

  return (
    <div className="impact-map">
      <svg width="100%" height="100%" className="impact-dots" aria-hidden="true">
        <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="0.85" fill="#d4ddd7" />
        </pattern>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      <div ref={viewport} className="impact-scroll">
        <div className={`impact-world${zoom > 100 || files.length > 5 ? ' is-scrollable' : ''}`}>
          <div className={`impact-graph${tall ? ' is-tall' : ''}`} style={{ zoom: zoom / 100 }}>
            <div className="impact-origin">
              <div className="impact-task">
                <Bot size={21} aria-hidden="true" />
                <div>Agent task<small>{files.length} {files.length === 1 ? 'file' : 'files'}</small></div>
              </div>
            </div>
            <svg className="impact-lines" height={extent} viewBox={`0 0 100 ${extent}`} preserveAspectRatio="none" aria-hidden="true">
              {tall && <path d={`M40 0 V${extent}`} />}
              {files.map((file, index) => (
                <path key={file.path}
                  d={tall ? `M40 ${index * spacing} H100` : `M0 ${extent / 2} C48 ${extent / 2} 52 ${index * spacing} 100 ${index * spacing}`}
                  className={index === active ? 'is-active' : file.findings.length ? 'is-flagged' : undefined}
                />
              ))}
            </svg>
            <div className="impact-stack">
              {files.map((file, index) => {
                const { path, additions, deletions, findings, related } = file
                const flagged = findings.length > 0
                const summary = [path, file.summary, ...findings.map(item => item.title),
                  related.length ? `Connected by imports to ${related.join(', ')}` : ''].filter(Boolean).join('\n')
                return (
                  <button key={path} type="button"
                    className={`impact-file${flagged ? ' is-flagged' : ''}`}
                    aria-pressed={index === active}
                    aria-label={`${path}, ${additions} additions, ${deletions} deletions${flagged ? ', flagged for review' : ''}`}
                    title={summary}
                    onClick={() => onSelect(path)}
                  >
                    <FileIcon path={path} />
                    <span className="impact-name">{path.split('/').pop()}</span>
                    {flagged && <TriangleAlert className="impact-alert" size={15} aria-hidden="true" />}
                    <span className="impact-delta">+{additions}<span>−{deletions}</span></span>
                  </button>
                )
              })}
            </div>
            <svg className="impact-lines impact-links" height={extent} viewBox={`0 0 100 ${extent}`} preserveAspectRatio="none" aria-hidden="true">
              {pairs.map(([a, b]) => {
                const offset = Math.min(78, 19 + (b - a) * 14)
                const y = a * spacing
                const end = b * spacing
                return (
                  <path key={`${a}-${b}`} className={a === active || b === active ? 'is-active' : undefined}
                    d={`M0 ${y} H${offset - 20} Q${offset} ${y} ${offset} ${y + 12} V${end - 12} Q${offset} ${end} ${offset - 20} ${end} H0`}
                  />
                )
              })}
            </svg>
          </div>
        </div>
      </div>
      {pairs.length > 0 && zoom <= 100 && (
        <span className="impact-key" title="A dashed line connects files linked by an import in the diff.">Import link</span>
      )}
      <div className="impact-controls" role="group" aria-label="Map zoom">
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 60} onClick={() => setZoom(zoom - 20)}><Minus size={15} /></button>
        <button type="button" aria-label="Reset zoom" title="Reset zoom" onClick={() => setZoom(100)}>{zoom}%</button>
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 180} onClick={() => setZoom(zoom + 20)}><Plus size={15} /></button>
      </div>
    </div>
  )
}
