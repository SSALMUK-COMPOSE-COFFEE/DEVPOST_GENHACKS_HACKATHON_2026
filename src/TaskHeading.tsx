import { useState } from 'react'
import { Pencil } from 'lucide-react'

export function TaskHeading({ task, onUpdate }: { task: string; onUpdate: (task: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null)
    return (
      <h1>
        {task}{' '}
        <button
          className="edit-task"
          aria-label="Edit task"
          title="Edit task"
          onClick={() => setDraft(task)}
        >
          <Pencil size={16} />
        </button>
      </h1>
    )
  return (
    <form
      className="edit-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!draft.trim()) return
        onUpdate(draft.trim())
        setDraft(null)
      }}
    >
      <textarea
        aria-label="Task description"
        maxLength={2000}
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      <p>
        To restrict the review scope, try “Only edit <code>{'`src/lib/csv.ts`'}</code>”. Rechecking keeps
        your review marks.
      </p>
      <div className="actions">
        <button type="submit" className="btn primary" disabled={!draft.trim()}>
          Recheck task
        </button>
        <button className="btn" type="button" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </div>
    </form>
  )
}
