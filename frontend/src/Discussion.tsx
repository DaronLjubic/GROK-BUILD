import { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowUp,
  AtSign,
  Check,
  ChevronRight,
  CircleCheck,
  CornerDownRight,
  File,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  PanelRightClose,
  Paperclip,
  RotateCcw,
  X,
} from 'lucide-react'
import { Avatar, IconButton } from './ui'
import {
  type Project,
  type Panel,
  type Section,
  type Note,
  type Message,
  members,
  sections,
  now,
} from './model'
import './discussion.css'

type Props = {
  panel: Panel
  choose: (panel: Panel) => void
  close: () => void
  project: Project
  log: (change: Partial<Project>, event: string) => void
  select: (id: number) => void
  selected: number | null
  add: () => void
  preview: (section: Section) => void
  review: () => void
}

function Post({ id, time, children }: { id: number; time: string; children: ReactNode }) {
  return (
    <div className="post">
      <Avatar id={id} />
      <div className="post-content">
        <div className="by">
          <strong>{id === -1 ? 'Dispatch' : members[id]}</strong>
          {id === 0 && <span className="role-tag">Client</span>}
          {id === -1 && <span className="ai-tag">AI</span>}
          <time>{time}</time>
        </div>
        {children}
      </div>
    </div>
  )
}

function Conversation({ project, preview, review }: Pick<Props, 'project' | 'preview' | 'review'>) {
  const thread = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (thread.current && (project.messages.length || project.approved))
      thread.current.scrollTop = thread.current.scrollHeight
  }, [project.messages.length, project.approved])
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
        <button className="build-card" onClick={review}>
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
      {project.messages.map((m, i) => (
        <Post key={i} id={3} time={m.time}>
          {m.text && <p>{m.text}</p>}
          {m.file && (
            <div className="file">
              <File size={14} />
              {m.file} · local
            </div>
          )}
        </Post>
      ))}
      {project.approved && (
        <div className="approved-banner">
          <CircleCheck size={15} />
          You approved version 3
        </div>
      )}
    </div>
  )
}

function Composer({ send }: { send: (m: Message) => void }) {
  const [text, setText] = useState('')
  const [file, setFile] = useState('')
  const [mention, setMention] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const attachment = useRef<HTMLInputElement>(null)
  function submit() {
    if (!text.trim() && !file) return
    send({ text: text.trim(), time: now(), file })
    setText('')
    setFile('')
    setMention(false)
    if (attachment.current) attachment.current.value = ''
    input.current?.focus()
  }
  return (
    <div className="composer-wrap">
      <div className="composer">
        {mention && (
          <div className="mention-list">
            {[-1, 0, 1, 2].map((n) => (
              <button
                key={n}
                onClick={() => {
                  setText((t) => t.replace(/@$/, '') + '@' + (n === -1 ? 'Dispatch' : members[n]) + ' ')
                  setMention(false)
                  input.current?.focus()
                }}
              >
                <Avatar id={n} />
                {n === -1 ? 'Dispatch' : members[n]}
              </button>
            ))}
          </div>
        )}
        {file && (
          <div className="file">
            <File size={14} />
            <span>{file}</span>
            <IconButton
              label="Remove attachment"
              onClick={() => {
                setFile('')
                if (attachment.current) attachment.current.value = ''
              }}
            >
              <X />
            </IconButton>
          </div>
        )}
        <textarea
          placeholder="Message the team or @Dispatch..."
          aria-label="Message the team"
          rows={2}
          ref={input}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setMention(e.target.value.endsWith('@'))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
            if (e.key === 'Escape') setMention(false)
          }}
        />
        <div className="compose-tools">
          <input
            type="file"
            ref={attachment}
            hidden
            onChange={(e) => setFile(e.target.files?.[0]?.name || '')}
          />
          <IconButton label="Attach file name locally" onClick={() => attachment.current?.click()}>
            <Paperclip />
          </IconButton>
          <IconButton label="Mention teammate" onClick={() => setMention(!mention)}>
            <AtSign />
          </IconButton>
          <IconButton label="Send message" className="send" disabled={!text.trim() && !file} onClick={submit}>
            <ArrowUp />
          </IconButton>
        </div>
      </div>
    </div>
  )
}

function Comments({
  project,
  select,
  selected,
  add,
  log,
}: Pick<Props, 'project' | 'select' | 'selected' | 'add' | 'log'>) {
  const [reply, setReply] = useState('')
  const [resolved, setResolved] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    setReply('')
    if (selected) {
      setResolved(!!project.notes.find((n) => n.id === selected)?.resolved)
      requestAnimationFrame(() =>
        list.current?.querySelector('[data-id="' + selected + '"]')?.scrollIntoView({ block: 'nearest' }),
      )
    }
  }, [selected])
  function update(note: Note, event: string) {
    log({ notes: project.notes.map((n) => (n.id === note.id ? note : n)) }, event)
    setReply('')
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
                {sections[n.section]} · v3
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
                  <b>You</b> {r}
                </span>
              </div>
            ))}
            {!resolved && selected === n.id && (
              <form
                className="reply-input"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (reply.trim())
                    update({ ...n, replies: [...n.replies, reply.trim()] }, 'You replied to comment #' + n.id)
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
  const { panel, choose, close, project, log } = props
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
      {panel === 'Chat' ? (
        <>
          <Conversation {...props} />
          <Composer
            send={(msg) => log({ messages: [...project.messages, msg] }, 'You sent a project message')}
          />
        </>
      ) : (
        <Comments {...props} />
      )}
    </aside>
  )
}
