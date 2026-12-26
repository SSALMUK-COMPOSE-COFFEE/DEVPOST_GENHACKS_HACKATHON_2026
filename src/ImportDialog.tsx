import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Check, CircleAlert, Copy, FileUp, LockKeyhole, Upload, X } from 'lucide-react'
import type { Trace } from './types'
import './import.css'

const command = 'git diff --no-color HEAD'
const maxBytes = 1024 * 1024
const sizeError = 'This diff exceeds 1 MiB. Split it into smaller patches and try again.'

type ImportProps = { onClose: () => void; onImport: (trace: Trace) => void }

export function ImportDialog({ onClose, onImport }: ImportProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [task, setTask] = useState('')
  const [diff, setDiff] = useState('')
  const [filename, setFilename] = useState('')
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [copyStatus, setCopyStatus] = useState('')

  useEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    modal.querySelector('textarea')?.focus()
    return () => modal.close()
  }, [])

  useEffect(() => {
    if (!copyStatus) return
    const timeout = window.setTimeout(() => setCopyStatus(''), 3000)
    return () => window.clearTimeout(timeout)
  }, [copyStatus])

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(command)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('Select the command to copy it manually.')
    }
  }

  async function readFile(files: FileList) {
    if (reading || !files.length) return
    if (files.length > 1) return setError('Choose a single .diff or .patch file.')
    const file = files[0]
    if (!/\.(diff|patch)$/i.test(file.name)) return setError('Choose a .diff or .patch file.')
    if (file.size > maxBytes) return setError(sizeError)
    setReading(true)
    try {
      const text = await file.text()
      if (!text.trim()) return setError('This file is empty. Choose a file that contains changes.')
      setError('')
      setDiff(text)
      setFilename(file.name)
    } catch {
      setError('Could not read that file. Try again or paste the diff.')
    } finally {
      setReading(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading) return
    if (!task.trim()) return setError('Enter the task you gave the agent.')
    if (!diff.trim()) return setError('Paste a diff or choose a .diff or .patch file.')
    if (diff.length > maxBytes || new TextEncoder().encode(diff).length > maxBytes) {
      return setError(sizeError)
    }
    try {
      onImport({ task: task.trim(), diff, label: filename || 'Pasted diff' })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not read this diff. Check the patch format.')
    }
  }

  return (
    <dialog
      className="import-dialog"
      ref={dialog}
      aria-labelledby="import-title"
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={event => {
        setDragging(false)
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        void readFile(event.dataTransfer.files)
      }}
    >
      <form onSubmit={submit}>
        <header>
          <span className="import-icon"><FileUp size={21} /></span>
          <h2 id="import-title">Import diff</h2>
          <button className="import-close" type="button" aria-label="Close" onClick={onClose}><X size={19} /></button>
        </header>
        <div className="import-body">
          <div>
            <label htmlFor="import-task">Original task</label>
            <textarea
              id="import-task"
              maxLength={2000}
              rows={2}
              placeholder="What did you ask the agent to do?"
              aria-describedby="import-scope"
              value={task}
              onChange={event => { setTask(event.target.value); setError('') }}
            />
            <p id="import-scope">Limit scope with “only” and backticks, like “Only edit <code>`src/auth.ts`</code>”.</p>
          </div>
          <div>
            <div className="import-row">
              <label htmlFor="import-patch">Git diff</label>
              <span className="import-filename" title={filename}>{filename}</span>
              <input
                ref={picker}
                type="file"
                accept=".diff,.patch"
                hidden
                onChange={event => {
                  if (event.target.files) void readFile(event.target.files)
                  event.target.value = ''
                }}
              />
              <button className="import-choose" type="button" disabled={reading} onClick={() => picker.current?.click()}>
                <Upload size={14} />{reading ? 'Reading…' : 'Choose file'}
              </button>
            </div>
            <textarea
              id="import-patch"
              className={dragging ? 'import-drag' : ''}
              rows={7}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              placeholder="Paste a diff or drop a .diff or .patch file here"
              aria-describedby="import-limits"
              readOnly={reading}
              value={diff}
              onChange={event => { setDiff(event.target.value); setFilename(''); setError('') }}
            />
            <div className="import-row import-info">
              <div className="import-command">
                <code>{command}</code>
                <button type="button" onClick={copyCommand} aria-label="Copy Git command" title="Copy Git command">
                  {copyStatus === 'Copied' ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
              <p id="import-limits">Up to 1 MiB · 200 files</p>
            </div>
            <p className="import-copy-status" role="status">{copyStatus || "This command excludes untracked files."}</p>
          </div>
          {error && <div className="import-error" role="alert"><CircleAlert size={16} />{error}</div>}
        </div>
        <footer>
          <p><LockKeyhole size={13} />Stays in this browser</p>
          <button className="import-cancel" type="button" onClick={onClose}>Cancel</button>
          <button className="import-submit" type="submit" disabled={reading}>Review changes <ArrowRight size={16} /></button>
        </footer>
      </form>
    </dialog>
  )
}
