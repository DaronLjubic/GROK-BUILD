import { createContext, useContext } from 'react'
import { ArrowUpRight, Check, ListPlus, NotebookPen, Sparkles } from 'lucide-react'
import type { Message } from './model'
import { labels, type Site } from './revisions'
type Actions = {
  open: (v: number) => void
  edit: (msg: Message) => void
  create: (msg: Message) => void
  record: (msg: Message) => void
  retry: (msg: Message) => void
}
export const ActionContext = createContext<Actions | null>(null)
export function ReplyActions({ message: m }: { message: Message }) {
  const a = useContext(ActionContext)
  if (!a) return null
  return (
    <div className="reply-actions">
      {m.changes && !m.applied && (
        <>
          <div className="reply-diff">
            {Object.entries(m.changes).map(([field, value]) => (
              <div key={field}>
                <b>{labels[field as keyof Site]}</b> {String(value)}
              </div>
            ))}
          </div>
          <button onClick={() => a.edit(m)}>
            <Sparkles size={14} />
            Review changes
          </button>
        </>
      )}
      {m.suggestion && !m.created && (
        <>
          <strong>{m.suggestion.title}</strong>
          <button onClick={() => a.create(m)}>
            <ListPlus size={14} />
            Create suggested task
          </button>
        </>
      )}
      {m.taskId && !m.recorded && !m.failed && (
        <button onClick={() => a.record(m)}>
          <NotebookPen size={14} />
          Add to DIS-{m.taskId}
        </button>
      )}
      {m.recorded && (
        <span>
          <Check size={14} />
          Saved to DIS-{m.taskId}
        </span>
      )}
      {m.created && (
        <span>
          <Check size={14} />
          Created DIS-{m.created}
        </span>
      )}
      {m.version && (
        <button onClick={() => a.open(m.version!)}>
          Open v{m.version}
          <ArrowUpRight size={14} />
        </button>
      )}
      {m.failed && <button onClick={() => a.retry(m)}>Retry</button>}
      {m.source && <small>{m.source}</small>}
    </div>
  )
}
