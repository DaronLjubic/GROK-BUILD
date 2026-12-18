import { useEffect, useRef, useState } from 'react'
import { ArrowUp, LoaderCircle, LockKeyhole, Square, Trash2, X } from 'lucide-react'
import { Avatar, IconButton } from './ui'
import { useTeam } from './team'
import { profiles } from './agents'
import { now, type Message } from './model'
import { ReplyActions } from './ReplyActions'
import type { useAgents } from './useAgents'
import './bot-chat.css'

type Props = {
  chat: ReturnType<typeof useAgents>
  messages: Message[]
  clear: (items: Message[]) => void
  notice: string
}
export default function BotChat({ chat, messages, clear, notice }: Props) {
  const { me } = useTeam()
  const { agent, live, setAgent, ask } = chat
  const id = agent!
  const bot = profiles[id]
  const active = chat.busy.includes(id)
  const [confirm, setConfirm] = useState(false)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const draft = drafts[id] || ''
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const thread = messages.filter((m) => m.channel === id && (m.participant ?? 3) === me)
  const close = () => setAgent(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    const el = body.current!
    el.scrollTop = el.scrollHeight
  }, [id, thread.length, active])
  useEffect(() => {
    input.current?.focus()
    setConfirm(false)
  }, [id])
  function send(text: string) {
    if (!active && text.trim() && ask({ channel: id, text: text.trim(), time: now() })) {
      setDrafts({ ...drafts, [id]: '' })
      input.current?.focus()
    }
  }
  return (
    <dialog
      className="direct-chat"
      ref={ref}
      aria-label={'Chat with ' + bot.name}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section>
        <header>
          <span>
            <LockKeyhole size={15} /> Direct chat
          </span>
          {thread.length > 0 && (
            <IconButton label="Clear conversation" disabled={active} onClick={() => setConfirm(!confirm)}>
              <Trash2 size={16} />
            </IconButton>
          )}
          <IconButton label="Close direct chat" onClick={close}>
            <X size={19} />
          </IconButton>
        </header>
        <nav aria-label="Choose an agent">
          {[4, 5, 6].map((a) => (
            <button key={a} aria-pressed={a === id} onClick={() => setAgent(a)}>
              <Avatar id={a} />
              {profiles[a].name}
            </button>
          ))}
        </nav>
        {confirm && (
          <div className="dm-confirm">
            Clear {bot.name}’s chat on this device?<button onClick={() => setConfirm(false)}>Cancel</button>
            <button
              onClick={() => {
                clear(thread)
                setConfirm(false)
              }}
            >
              Clear
            </button>
          </div>
        )}
        <div ref={body} className="dm-body" role="log" aria-label="Conversation">
          <div className="dm-intro">
            <Avatar id={id} />
            <div>
              <h2>{bot.name}</h2>
              <span style={{ color: bot.color }} aria-hidden>
                ●
              </span>{' '}
              {bot.role}
            </div>
          </div>
          <p>{bot.greeting}</p>
          {!thread.length && (
            <div className="dm-prompts">
              {bot.starters.map((s) => (
                <button key={s} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {thread.map((m) => (
            <div key={m.id} className={'dm-item ' + (m.author === me ? 'dm-own' : '')}>
              <Avatar id={m.author!} />
              <div>
                <strong>{m.author === me ? 'You' : bot.name}</strong>
                <time>{m.time}</time>
                <p>{m.text}</p>
                {m.author === id && <ReplyActions message={m} />}
              </div>
            </div>
          ))}
          {active && (
            <div className="dm-wait">
              <LoaderCircle size={16} /> {bot.name} is thinking…
            </div>
          )}
        </div>
        {notice && (
          <div className="dm-notice" role="status">
            {notice}
          </div>
        )}
        <footer>
          <div className="dm-scope">
            {live
              ? 'Codex receives your message, recent chat, preview, tasks and feedback.'
              : 'Local guide · Built-in replies on this device. Live AI is off.'}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              send(draft)
            }}
          >
            <textarea
              ref={input}
              placeholder={'Message ' + bot.name + '…'}
              aria-label={'Message ' + bot.name}
              rows={2}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDrafts({ ...drafts, [id]: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send(draft)
                }
              }}
            />
            {active ? (
              <button type="button" aria-label="Stop reply" onClick={() => chat.stop(id)}>
                <Square size={13} fill="currentColor" />
              </button>
            ) : (
              <button aria-label="Send message" disabled={!draft.trim()}>
                <ArrowUp size={19} />
              </button>
            )}
          </form>
        </footer>
      </section>
    </dialog>
  )
}
