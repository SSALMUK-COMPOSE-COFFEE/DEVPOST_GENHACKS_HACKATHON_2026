import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Download,
  FileCode2,
  Files,
  List,
  LockKeyhole,
  Network,
  Plus,
  TriangleAlert,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './app.css'
import type { Trace } from './types'
import { TaskHeading } from './TaskHeading'
import { demo } from './demo'
import { parseDiff } from './parse'
import { analyze } from './analyze'
import { buildReport } from './report'
import { DiffView } from './DiffView'
import { ImpactMap } from './ImpactMap'
import { ImportDialog } from './ImportDialog'

function prepare(trace: Trace) {
  const files = analyze(parseDiff(trace.diff), trace.task)
  if (!files.length) throw new Error('No file changes found.')
  const flagged = files.filter((f) => f.findings.length)
  return { trace, files, flagged, selected: (flagged[0] ?? files[0]).path }
}

function App() {
  const [session, setSession] = useState(() => prepare(demo))
  const { trace, files, flagged, selected } = session
  const [notes, setNotes] = useState(new Map<string, string>())
  const [reviewed, setReviewed] = useState(new Set<string>())
  const [revision, setRevision] = useState(0)
  const [dialog, setDialog] = useState(false)
  const [list, setList] = useState(false)
  const diff = useRef<HTMLElement>(null)
  const inspector = useRef<HTMLElement>(null)
  const file = files.find((f) => f.path === selected)!
  const hasFlags = file.findings.length > 0
  const queue = hasFlags ? flagged : files
  const index = queue.indexOf(file)
  const showDiff = () => requestAnimationFrame(() => diff.current?.scrollIntoView({ block: 'start' }))
  function select(path: string, jump = false) {
    setSession((prev) => ({ ...prev, selected: path }))
    if (jump) showDiff()
    else if (window.innerWidth < 900)
      requestAnimationFrame(() => inspector.current?.scrollIntoView({ block: 'start' }))
  }
  function load(trace: Trace) {
    const next = prepare(trace)
    setRevision((r) => r + 1)
    setSession(next)
    setNotes(new Map())
    setReviewed(new Set())
    setList(next.files.length > 12)
    setDialog(false)
    window.scrollTo(0, 0)
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([buildReport(trace, files, reviewed, notes)], { type: 'text/markdown;charset=utf-8' }),
    )
    a.download = 'agenttrace-review.md'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  function toggle() {
    const next = new Set(reviewed)
    if (next.has(selected)) next.delete(selected)
    else next.add(selected)
    setReviewed(next)
  }
  return (
    <>
      <header className="top">
        <div className="wrap row">
          <div className="brand">
            <img width="34" src="/mark.svg" alt="" />
            AgentTrace
          </div>
          <span className="local">
            <LockKeyhole size={14} />
            Runs locally
          </span>
          <div className="actions">
            {trace !== demo && (
              <button className="btn sample" onClick={() => load(demo)}>
                Load sample
              </button>
            )}
            <button className="btn" onClick={download}>
              <Download size={16} />
              Export report
            </button>
            <button className="btn primary" onClick={() => setDialog(true)}>
              <Plus size={17} />
              New trace
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="intro">
          <div className="task">
            <div className="kicker">
              Agent task <span>{trace.label}</span>
            </div>
            <TaskHeading
              key={revision}
              task={trace.task}
              onUpdate={(task) => {
                if (task !== trace.task) setSession(prepare({ ...trace, task }))
              }}
            />
            <div className="stats">
              <span>
                <Files size={16} />
                {files.length} {files.length === 1 ? 'file' : 'files'} changed
              </span>
              <b>+{files.reduce((n, f) => n + f.additions, 0)}</b>
              <b>−{files.reduce((n, f) => n + f.deletions, 0)}</b>
              {flagged.length > 0 && (
                <button
                  onClick={() => select((flagged.find((f) => !reviewed.has(f.path)) ?? flagged[0]).path)}
                >
                  <TriangleAlert size={15} />
                  {flagged.length} flagged
                </button>
              )}
            </div>
          </div>
          <div className="progress">
            <div>
              <CheckCircle2 size={16} />
              {reviewed.size} of {files.length} reviewed
            </div>
            <progress max={files.length} value={reviewed.size} aria-label="Review progress" />
          </div>
        </section>
        <div className="workspace">
          <section className="card graph">
            <div className="bar">
              <h2>{list ? 'Changed files' : 'Impact map'}</h2>
              <div className="switch">
                <button aria-pressed={!list} onClick={() => setList(false)}>
                  <Network size={15} />
                  Map
                </button>
                <button aria-pressed={list} onClick={() => setList(true)}>
                  <List size={16} />
                  Files
                </button>
              </div>
            </div>
            {list ? (
              <div className="filelist">
                {files.map((f) => (
                  <button key={f.path} aria-pressed={f === file} onClick={() => select(f.path)}>
                    {reviewed.has(f.path) ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                    <span>{f.path}</span>
                    {!!f.findings.length && <TriangleAlert color="#ac520b" size={16} />}
                    <b>+{f.additions}</b>
                    <b>−{f.deletions}</b>
                  </button>
                ))}
              </div>
            ) : (
              <ImpactMap files={files} selected={selected} onSelect={(path) => select(path)} />
            )}
          </section>
          <aside className="card inspector" ref={inspector}>
            <div className="bar">
              <h2>File review</h2>
              <div className="step">
                {queue.length > 1 && (
                  <>
                    <span>
                      {index + 1} / {queue.length} {hasFlags ? 'flagged' : 'files'}
                    </span>
                    {[-1, 1].map((d) => (
                      <button
                        key={d}
                        aria-label={
                          (d < 0 ? 'Previous' : 'Next') + (hasFlags ? ' flagged file' : ' file')
                        }
                        onClick={() => select(queue[(index + d + queue.length) % queue.length].path)}
                      >
                        {d < 0 ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
            <div className="detail" aria-live="polite">
              <div className="filename">
                <FileCode2 size={20} />
                {selected.split('/').pop()}
                {reviewed.has(selected) && <CheckCircle2 size={18} />}
              </div>
              <div className="filepath">{selected}</div>
              <p>{file.summary}</p>
              {file.findings.map((f, i) => (
                <div className="finding" key={i}>
                  <strong>
                    <TriangleAlert size={17} />
                    {f.title}
                  </strong>
                  <p>{f.detail}</p>
                </div>
              ))}
              {!hasFlags && (
                <div className="clear">
                  <CheckCircle2 size={17} />
                  No flags from local checks
                </div>
              )}
            </div>
            <button className="btn inspect" onClick={showDiff}>
              View diff <ArrowDown size={15} />
            </button>
          </aside>
        </div>
        <section className="card diffcard" ref={diff}>
          <DiffView
            key={revision}
            file={file}
            reviewed={reviewed.has(selected)}
            onToggle={toggle}
            onSelect={(path) => select(path, true)}
          />
          <label className="review-note">
            Reviewer note
            <textarea
              key={selected}
              maxLength={1200}
              rows={2}
              placeholder="Add a question or decision for this file. Included in your report."
              value={notes.get(selected) ?? ''}
              onChange={event => setNotes(new Map(notes).set(selected, event.target.value))}
            />
          </label>
        </section>
        <footer>
          AgentTrace uses local rules to flag changes. Verify the diff before merging. Review progress
          lasts until you reload or open another trace.
        </footer>
      </main>
      {dialog && <ImportDialog onClose={() => setDialog(false)} onImport={load} />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
