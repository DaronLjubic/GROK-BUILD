import { useState, useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import {
  ArrowUp,
  AtSign,
  Check,
  ChevronRight,
  CircleCheck,
  CornerDownRight,
  Download,
  File,
  LoaderCircle,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  PanelRightClose,
  Paperclip,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { Avatar, IconButton } from './ui'
import { isBot, useTeam } from './team'
import { currentVersion } from './revisions'
import { ReplyActions } from './ReplyActions'
import { type Project, type Panel, type Section, type Note, type Message, sections, now } from './model'
import './discussion.css'

type Props = {
  panel: Panel
  choose: (panel: Panel) => void
  close: () => void
  project: Project
  log: (change: Partial<Project>, event: string) => boolean | void
  select: (id: number) => void
  selected: number | null
  add: () => void
  preview: (section: Section) => void
  review: () => void
  ask: (msg: Message) => boolean | void
  busy?: boolean
  live?: boolean
  requestChange: (note: Note) => void
  openVersion: (version: number) => void
}

function Post({
  id,
  time,
  children,
  actions,
}: {
  id: number
  time: string
  children: ReactNode
  actions?: ReactNode
}) {
  const { people, specialties } = useTeam()
  return (
    <div className="post">
      <Avatar id={id} />
      <div className="post-content">
        <div className="by">
          <strong>{id === -1 ? 'Dispatch' : people[id]}</strong>
          {specialties[id] === 'Client' && <span className="role-tag">Client</span>}
          {(id === -1 || isBot(id)) && <span className="ai-tag">AI</span>}
          <time>{time}</time>
          {actions}
        </div>
        {children}
      </div>
    </div>
  )
}

// Match complete names, excluding email addresses and partial usernames.
function mentionPattern(people: string[]) {
  const names = people
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp('(?<![\\p{L}\\p{N}_])(@(?:' + names.join('|') + '))(?![\\p{L}\\p{N}_])', 'iu')
}

function Conversation({ project, preview, review, openVersion, log, busy }: Props) {
  const { me, people } = useTeam()
  const [deleting, setDeleting] = useState<Message | null>(null)
  const thread = useRef<HTMLDivElement>(null)
  const messages = project.messages.filter((m) => m.channel == null)
  const version = currentVersion(project)
  const mention = mentionPattern(['Dispatch', ...people])
  useEffect(() => {
    if (thread.current && (messages.length || project.approved || busy))
      thread.current.scrollTop = thread.current.scrollHeight
  }, [messages.length, project.approved, busy])
  return (
    <div className="thread" ref={thread}>
      <div className="today">Today</div>
      <Post id={0} time="10:24 AM">
        <p>We’re open on Sundays now, 9am–2pm. Can we update the hours and add a “Reserve a table” button?</p>
      </Post>
      <Post id={-1} time="10:24 AM">
        <p>Here’s my plan for the homepage.</p>
        <div className="plan-list">
          <button onClick={() => preview('visit')}>
            <CircleCheck />
            Update Sunday hours
          </button>
          <button onClick={() => preview('booking')}>
            <CircleCheck />
            Add reservation button
          </button>
        </div>
      </Post>
      <Post id={1} time="10:25 AM">
        <p>Looks good, go ahead!</p>
      </Post>
      <Post id={-1} time="10:26 AM">
        <p>Both changes are live in the preview. Ready for your review!</p>
        <button
          className="build-card"
          onClick={() => {
            openVersion(3)
            if (version === 3) review()
          }}
        >
          <span className="mini-site">Flora</span>
          <span>
            <strong>
              Homepage <span>v3</span>
            </strong>
            <small>
              <CircleCheck size={13} />2 checks passed
            </small>
          </span>
          <ChevronRight className="build-chevron" size={16} />
        </button>
      </Post>
      {messages.map((m, i) => {
        const author = m.author ?? 3
        return (
          <Post
            key={m.id ?? i}
            id={author}
            time={m.time}
            actions={
              author === me && (
                <IconButton
                  className="remove-message"
                  label="Delete message"
                  onClick={() => setDeleting(m === deleting ? null : m)}
                >
                  <Trash2 />
                </IconButton>
              )
            }
          >
            {m.text && (
              <p>{m.text.split(mention).map((part, j) => (j % 2 ? <mark key={j}>{part}</mark> : part))}</p>
            )}
            {m.file &&
              (m.data?.startsWith('data:') ? (
                <a className="file" href={m.data} download={m.file} title={'Download ' + m.file}>
                  <File size={15} />
                  <span>{m.file}</span>
                  <Download size={15} />
                </a>
              ) : (
                <div className="file">
                  <File size={14} />
                  <span>{m.file}</span>File unavailable
                </div>
              ))}
            {(author === -1 || isBot(author)) && <ReplyActions message={m} />}
            {m === deleting && author === me && (
              <div className="confirm-removal">
                Delete message?
                <button onClick={() => setDeleting(null)}>Cancel</button>
                <button
                  onClick={() => {
                    const messages = project.messages.filter((entry) => entry !== m)
                    if (log({ messages }, 'You deleted a team message') !== false) setDeleting(null)
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </Post>
        )
      })}
      {busy && (
        <div className="chat-wait" role="status">
          <LoaderCircle size={15} /> Preparing a reply…
        </div>
      )}
      {project.approved && (
        <div className="approved-banner">
          <CircleCheck size={15} />
          Version {version} approved{project.approver && ' by ' + project.approver}
        </div>
      )}
    </div>
  )
}

function Composer({ project, log, ask, busy, panel, live }: Props) {
  const { people, me, humans, specialties } = useTeam()
  const [text, setText] = useState('')
  const [file, setFile] = useState<{ file: string; data: string }>()
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [mention, setMention] = useState<{ start: number; end: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLTextAreaElement>(null)
  const pendingCaret = useRef<number | null>(null)
  const attachment = useRef<HTMLInputElement>(null)
  const listId = useId()
  const agents = people.map((_, i) => i).filter(isBot)
  const name = (id: number) => (id === -1 ? 'Dispatch' : people[id])
  const choices = mention
    ? [-1, ...agents, ...humans.filter((id) => id !== me)].filter((id) =>
        name(id).toLowerCase().includes(mention.query),
      )
    : []
  const agentMention = mentionPattern(['Dispatch', ...agents.map(name)]).test(text)
  const disabled = (!text.trim() && !file) || reading || (busy && agentMention)
  const selected = choices[active] ?? choices[0]
  useLayoutEffect(() => {
    const position = pendingCaret.current
    if (position === null) return
    input.current?.focus()
    input.current?.setSelectionRange(position, position)
    pendingCaret.current = null
  }, [text, mention])

  useEffect(() => {
    if (selected !== undefined)
      document.getElementById(listId + '-' + selected)?.scrollIntoView({ block: 'nearest' })
  }, [selected, listId])

  function showMentions(element: HTMLTextAreaElement, explicit = false) {
    const { value, selectionStart: end, selectionEnd } = element
    const match = /(?<![\p{L}\p{N}_])@([^@\n]*)$/u.exec(value.slice(0, end))
    const part = match?.[1].toLowerCase()
    const matchesName =
      part !== undefined && ['Dispatch', ...people].some((n) => n?.toLowerCase().includes(part))
    setActive(0)
    if (match && matchesName) setMention({ start: match.index, end: selectionEnd, query: part })
    else if (explicit) setMention({ start: end, end: selectionEnd, query: '' })
    else setMention(null)
  }

  function insertMention(id: number) {
    if (!mention) return
    const before = text.slice(0, mention.start)
    const after = text.slice(mention.end)
    const prefix = before + (/\S$/.test(before) ? ' ' : '') + '@' + name(id) + ' '
    pendingCaret.current = prefix.length
    setText(prefix + after.replace(/^ /, ''))
    setMention(null)
  }

  function attach(item?: File) {
    if (!item) return
    setFile(undefined)
    setError('')
    if (item.size > 1024 * 1024) {
      setError('File too large. Choose a file up to 1 MB.')
      return
    }
    const reader = new FileReader()
    setReading(true)
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setFile({ file: item.name, data: reader.result })
      else setError('Couldn’t read this file. Choose another file or try again.')
      setReading(false)
    }
    reader.readAsDataURL(item)
  }

  function submit() {
    if (disabled) return
    const msg = { text: text.trim(), time: now(), author: me, ...file }
    const sent = agentMention
      ? ask(msg)
      : log({ messages: [...project.messages, msg] }, 'You sent a project message')
    if (sent === false) {
      setError('Message not sent. Your draft is still here. Please try again.')
      return
    }
    setText('')
    setFile(undefined)
    setMention(null)
    setError('')
    input.current?.focus()
  }

  return (
    <div className="composer-wrap" hidden={panel !== 'Chat'}>
      <div
        className="composer"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setMention(null)
        }}
      >
        {choices.length > 0 && (
          <div className="mention-list" id={listId} role="listbox" aria-label="Mention a teammate or agent">
            {choices.map((id) => (
              <button
                key={id}
                id={listId + '-' + id}
                role="option"
                aria-label={name(id)}
                aria-selected={id === selected}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertMention(id)}
              >
                <Avatar id={id} />
                <span>{name(id)}</span>
                <small>{id === -1 ? 'AI assistant' : specialties[id]}</small>
              </button>
            ))}
          </div>
        )}
        {error && (
          <div className="chat-error" role="alert">
            {error}
            <IconButton label="Dismiss error" onClick={() => setError('')}>
              <X />
            </IconButton>
          </div>
        )}
        {reading && (
          <div className="chat-wait" role="status">
            <LoaderCircle size={14} /> Reading file…
          </div>
        )}
        {file && (
          <div className="file">
            <File size={14} />
            <span title={file.file}>{file.file}</span>
            <IconButton label="Remove attachment" onClick={() => setFile(undefined)}>
              <X />
            </IconButton>
          </div>
        )}
        <textarea
          placeholder="Message the team or @Dispatch..."
          aria-label="Message the team"
          aria-autocomplete="list"
          aria-controls={choices.length ? listId : undefined}
          aria-activedescendant={choices.length ? listId + '-' + selected : undefined}
          rows={2}
          ref={input}
          value={text}
          onClick={(e) => showMentions(e.currentTarget)}
          onChange={(e) => {
            setText(e.currentTarget.value)
            showMentions(e.currentTarget)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (choices.length) {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setMention(null)
                return
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const step = e.key === 'ArrowDown' ? 1 : -1
                setActive((active + step + choices.length) % choices.length)
                return
              }
              if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
                e.preventDefault()
                insertMention(selected)
                return
              }
              if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'].includes(e.key)) setMention(null)
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />
        {agentMention && (
          <div className="chat-provider" role="status">
            <Sparkles size={13} />
            {live
              ? 'Sending shares this message, site details, tasks, comments and recent team chat with Codex.'
              : 'Local guide · Replies use built-in rules.'}
          </div>
        )}
        <div className="compose-tools">
          <input
            type="file"
            ref={attachment}
            hidden
            onChange={(e) => {
              attach(e.currentTarget.files?.[0])
              e.currentTarget.value = ''
            }}
          />
          <IconButton
            label="Attach file"
            title="Attach file (up to 1 MB)"
            disabled={reading}
            onClick={() => {
              setMention(null)
              attachment.current?.click()
            }}
          >
            <Paperclip />
          </IconButton>
          <IconButton
            label="Mention teammate"
            onClick={() => {
              input.current?.focus()
              if (choices.length) setMention(null)
              else if (input.current) showMentions(input.current, true)
            }}
          >
            <AtSign />
          </IconButton>
          <IconButton label="Send message" className="send" disabled={disabled} onClick={submit}>
            <ArrowUp />
          </IconButton>
        </div>
      </div>
    </div>
  )
}

function Comments({ project, select, selected, add, log, requestChange, busy, live }: Props) {
  const { people, me } = useTeam()
  const [reply, setReply] = useState('')
  const [resolved, setResolved] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setReply('')
    if (selected != null) {
      setResolved(!!project.notes.find((n) => n.id === selected)?.resolved)
      requestAnimationFrame(() =>
        list.current?.querySelector('[data-id="' + selected + '"]')?.scrollIntoView({ block: 'nearest' }),
      )
    }
  }, [selected])
  function update(note: Note, event: string) {
    const notes = project.notes.map((n) => (n.id === note.id ? note : n))
    if (log({ notes }, event) !== false && selected === note.id) setReply('')
  }
  return (
    <div className="comment-scroll" ref={list}>
      <div className="comment-filters">
        <button className={!resolved ? 'active' : ''} onClick={() => setResolved(false)}>
          Open
        </button>
        <button className={resolved ? 'active' : ''} onClick={() => setResolved(true)}>
          Resolved
        </button>
        <button className="add-comment" onClick={add}>
          <MessageSquarePlus size={15} />
          Add pin
        </button>
      </div>
      {project.notes
        .filter((n) => n.resolved === resolved)
        .map((n) => (
          <div key={n.id} data-id={n.id} className={'note ' + (selected === n.id ? 'selected' : '')}>
            <div className="note-label">
              <button onClick={() => select(n.id)}>
                <b>{n.id}</b>
                {sections[n.section]} · v{n.version ?? 3}
              </button>
              <IconButton
                label={resolved ? 'Reopen comment' : 'Resolve comment'}
                onClick={() =>
                  update(
                    { ...n, resolved: !resolved },
                    'You ' + (resolved ? 'reopened' : 'resolved') + ' comment #' + n.id,
                  )
                }
              >
                {resolved ? <RotateCcw /> : <CircleCheck />}
              </IconButton>
            </div>
            <Post id={n.author} time={n.time}>
              <button className="note-text" onClick={() => select(n.id)}>
                {n.text}
              </button>
            </Post>
            {n.replies.map((r, i) => (
              <div key={i} className="reply">
                <CornerDownRight size={13} />
                <span>
                  <b>{(n.replyAuthors?.[i] ?? 3) === me ? 'You' : people[n.replyAuthors?.[i] ?? 3]}</b> {r}
                </span>
              </div>
            ))}
            {!resolved && (
              <button
                className="note-request"
                title={
                  live
                    ? 'Send feedback and project context to Codex for Nova’s proposal'
                    : 'Ask Nova’s local guide'
                }
                disabled={busy}
                onClick={() => requestChange(n)}
              >
                <Sparkles size={14} /> Request change
              </button>
            )}
            {!resolved && selected === n.id && (
              <form
                className="reply-input"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!reply.trim()) return
                  update(
                    {
                      ...n,
                      replies: [...n.replies, reply.trim()],
                      replyAuthors: [...n.replies.map((_, i) => n.replyAuthors?.[i] ?? 3), me],
                    },
                    'You replied to comment #' + n.id,
                  )
                }}
              >
                <input
                  placeholder="Write a reply…"
                  aria-label="Reply"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                />
                <button aria-label="Post reply" disabled={!reply.trim()}>
                  <ArrowUp size={17} />
                </button>
              </form>
            )}
          </div>
        ))}
      {!project.notes.some((n) => n.resolved === resolved) && (
        <div className="empty-notes">
          <Check />
          No {resolved ? 'resolved' : 'open'} comments
        </div>
      )}
    </div>
  )
}

export default function Discussion(props: Props) {
  const { panel, choose, close, project } = props
  const { me } = useTeam()
  return (
    <aside className="discussion" aria-label="Project discussion">
      <div className="discussion-tabs">
        {(['Chat', 'Comments'] as const).map((tab) => (
          <button key={tab} className={panel === tab ? 'active' : ''} onClick={() => choose(tab)}>
            {tab === 'Chat' ? <MessageSquare size={16} /> : <MessageCircle size={16} />}
            {tab}
            {tab === 'Comments' && <span>{project.notes.filter((n) => !n.resolved).length}</span>}
          </button>
        ))}
        <IconButton label="Close panel" onClick={close}>
          <PanelRightClose />
        </IconButton>
      </div>
      {panel === 'Chat' ? <Conversation {...props} /> : <Comments {...props} />}
      <Composer key={me} {...props} />
    </aside>
  )
}
