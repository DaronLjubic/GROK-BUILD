import { useState, useRef, useEffect, useLayoutEffect, type DragEvent, type ReactNode } from 'react'
import {
  ArrowDownUp,
  ArrowUpRight,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleCheck,
  CircleDashed,
  CircleDot,
  CircleFadingArrowUp,
  Columns3,
  Copy,
  Ellipsis,
  Filter,
  History,
  List,
  MessageSquare,
  Monitor,
  PanelLeft,
  Pencil,
  Play,
  Plus,
  Search,
  Settings,
  Share2,
  Trash2,
  UserRoundPlus,
  X,
} from 'lucide-react'
import Bot from './Bot'
import { Avatar, IconButton, Modal, Popover } from './ui'
import { type Project, type Screen } from './model'
import { stages, priorities, tags, type Task } from './tasks'
import { agentIds, isBot, useTeam } from './team'
import { currentVersion, siteAt } from './revisions'
import './board.css'

const bots = [4, 5, 6]
function Face({ id, size = 22 }: { id: number; size?: number }) {
  return isBot(id) ? <Bot id={agentIds[id - 4]} size={size} /> : <Avatar id={id} />
}
function Status({ stage }: { stage: number }) {
  const Icon = [CircleDashed, CircleFadingArrowUp, CircleDot, CircleCheck][stage]
  return <Icon className={'stage-icon s' + stage} size={16} />
}
function Priority({ value }: { value: number }) {
  return (
    <span
      role="img"
      aria-label={priorities[value] + ' priority'}
      title={priorities[value] + ' priority'}
      className={'priority p' + value}
    >
      <i />
      <i />
      <i />
    </span>
  )
}

type Props = {
  project: Project
  view: Screen
  go: (v: Screen) => void
  share: () => void
  settings: () => void
  runTask: (task: Task) => void
  live: boolean
  botChat: (id: number) => void
  activeBot?: number | null
  reset: () => void
  approve: () => void
  chat: () => void
  reviewNotes: () => void
  log: (change: Partial<Project>, event: string) => void
  children: ReactNode
}

function TaskEditor({
  live,
  task,
  isNew,
  close,
  save,
  preview,
  notes,
  focusComment,
  run,
  approved,
}: {
  task: Task
  isNew: boolean
  close: () => void
  save: (t: Task) => void
  preview: () => void
  notes: () => void
  focusComment: boolean
  run: (task: Task) => void
  live: boolean
  approved: boolean
}) {
  const { people, specialties, humans, me } = useTeam()
  const [value, setValue] = useState(task)
  const [comment, setComment] = useState('')
  const commentInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusComment) commentInput.current?.focus()
  }, [focusComment])
  const change = (patch: Partial<Task>) => setValue({ ...value, ...patch })
  const result = () => ({
    ...value,
    title: value.title.trim(),
    comments: comment.trim() ? [...value.comments, people[me] + ' · ' + comment.trim()] : value.comments,
  })
  return (
    <Modal title={isNew ? 'New task' : 'DIS-' + task.id} close={close}>
      <form
        className="task-editor"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.title.trim()) save(result())
        }}
      >
        <label>
          Task title
          <input
            autoFocus={isNew}
            required
            maxLength={105}
            placeholder="What needs to be done?"
            value={value.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            value={value.detail}
            placeholder="Add context for the assignee…"
            onChange={(e) => change({ detail: e.target.value })}
          />
        </label>
        <div className="editor-grid">
          <label>
            Assigned to
            <select value={value.owner} onChange={(e) => change({ owner: +e.target.value })}>
              <optgroup label="Teammates">
                {humans.map((i) => (
                  <option value={i} key={i}>
                    {people[i]}
                  </option>
                ))}
              </optgroup>
              <optgroup label="AI agents">
                {bots.map((i) => (
                  <option value={i} key={i}>
                    {people[i]} · {specialties[i]}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            Status
            <select value={value.stage} onChange={(e) => change({ stage: +e.target.value })}>
              {stages.map((s, i) => (
                <option key={s} value={i} disabled={i === 3 && task.cover === 'site' && !approved}>
                  {i === 3 && task.cover === 'site' && !approved ? 'Done · approval required' : s}
                </option>
              ))}
            </select>
          </label>
          <label>
            Label
            <select value={value.tag} onChange={(e) => change({ tag: e.target.value })}>
              {tags.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select value={value.priority} onChange={(e) => change({ priority: +e.target.value })}>
              {priorities.map((p, i) => (
                <option key={p} value={i}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>
        {isBot(value.owner) && (
          <div className="agent-help">
            <Face id={value.owner} size={25} />
            <span>
              {people[value.owner]} · {specialties[value.owner]}
            </span>
            {!isNew && (
              <button
                type="button"
                className="btn run-task"
                disabled={!value.title.trim()}
                onClick={() => {
                  const updated = result()
                  if (value !== task || comment.trim()) save(updated)
                  else close()
                  run(updated)
                }}
              >
                <Play size={13} /> Run agent
              </button>
            )}
          </div>
        )}
        {live && isBot(value.owner) && !isNew && (
          <small className="agent-disclosure">
            Run agent sends this task, its comments, recent chat and project context to Codex.
          </small>
        )}
        {task.cover === 'site' && (
          <div className="linked-preview">
            <button type="button" onClick={preview}>
              Open preview <ArrowUpRight size={14} />
            </button>
            <button type="button" onClick={notes}>
              View feedback <MessageSquare size={13} />
            </button>
          </div>
        )}
        {task.comments.map((text, i) => (
          <div className="sample-reply" key={i}>
            <MessageSquare size={13} />
            {text}
          </div>
        ))}
        {!isNew && (
          <label>
            Comment
            <input
              ref={commentInput}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add a comment…"
            />
          </label>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button disabled={!value.title.trim()} className="btn primary">
            {isNew ? 'Create task' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

type CardMenu = { id: number; anchor: HTMLButtonElement }
type DropTarget = { stage: number; before: number | null }

// The scrollable lanes must not clip the menu of the last card.
function TaskMenu({
  anchor,
  close,
  children,
}: {
  anchor: HTMLButtonElement
  close: (next: null) => void
  children: ReactNode
}) {
  const menu = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = menu.current!
    function position() {
      const { top, bottom, right, left } = anchor.getBoundingClientRect()
      const frame = anchor.closest('.board-grid')?.getBoundingClientRect()
      if (
        !frame ||
        top >= frame.bottom ||
        bottom <= frame.top ||
        left >= frame.right ||
        right <= frame.left
      ) {
        close(null)
        return
      }
      const above = bottom + node.offsetHeight + 12 > innerHeight && top > innerHeight - bottom
      const y = above ? top - node.offsetHeight - 4 : bottom + 4
      node.style.top = Math.max(8, Math.min(innerHeight - node.offsetHeight - 8, y)) + 'px'
      node.style.left =
        Math.max(8, Math.min(innerWidth - node.offsetWidth - 8, right - node.offsetWidth)) + 'px'
    }
    position()
    node.querySelector('button')?.focus({ preventScroll: true })
    function dismiss(event: Event) {
      if (!node.contains(event.target as Node) && !anchor.contains(event.target as Node)) close(null)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    document.addEventListener('scroll', position, true)
    window.addEventListener('resize', position)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
      document.removeEventListener('scroll', position, true)
      window.removeEventListener('resize', position)
    }
  }, [anchor, close])
  return (
    <div
      className="popover task-menu"
      ref={menu}
      role="group"
      aria-label="Task actions"
      onClick={() => close(null)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          close(null)
          anchor.focus({ preventScroll: true })
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          const buttons = Array.from(e.currentTarget.querySelectorAll('button'))
          const next =
            buttons.indexOf(document.activeElement as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)
          buttons[(next + buttons.length) % buttons.length]?.focus()
        }
      }}
    >
      {children}
    </div>
  )
}

export default function Board({
  live,
  project,
  view,
  go,
  share,
  settings,
  runTask,
  botChat,
  activeBot,
  reset,
  approve,
  chat,
  reviewNotes,
  log,
  children,
}: Props) {
  const { people, specialties, humans, me } = useTeam()
  const teammates = [1, 2, 0, ...humans.filter((id) => id >= 3)].filter(
    (id) => id !== me && humans.includes(id),
  )
  const [owner, setOwner] = useState(-1)
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState('Default')
  const [list, setList] = useState(false)
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Task | null>(null)
  const [focusComment, setFocusComment] = useState(false)
  const [menu, setMenu] = useState<CardMenu | null>(null)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [pop, setPop] = useState('')
  const [drag, setDrag] = useState<DropTarget | null>(null)
  const dragging = useRef<number | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [nav, setNav] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const target = project.tasks.find((t) => t.id === menu?.id)
  const removing = project.tasks.find((t) => t.id === deleteId)
  const isNew = edit?.id === 0
  const onBoard = view === 'Board'
  const filtered = owner !== -1 || tag !== '' || query.trim().length > 0
  useEffect(() => {
    if (edit?.id && !project.tasks.some((task) => task.id === edit.id)) setEdit(null)
    if (!target && menu) setMenu(null)
    if (!removing && deleteId !== null) setDeleteId(null)
    if (owner !== -1 && !humans.includes(owner) && !isBot(owner)) setOwner(-1)
  }, [project.tasks, edit, menu, target, removing, deleteId, owner, humans])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') setNav(false)
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        onBoard &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onBoard])
  function matches(t: Task) {
    return (
      (owner === -1 || t.owner === owner) &&
      (!tag || t.tag === tag) &&
      ['DIS-' + t.id, t.title, t.detail, t.tag, people[t.owner], stages[t.stage]]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
  }
  const ordered = [...project.tasks]
  if (sort === 'Priority') ordered.sort((a, b) => b.priority - a.priority)
  if (sort === 'Newest') ordered.sort((a, b) => b.id - a.id)
  if (sort === 'Assignee') ordered.sort((a, b) => people[a.owner].localeCompare(people[b.owner]))
  const tasks = ordered.filter(matches)
  const firstLane = stages.findIndex((_, i) => tasks.some((task) => task.stage === i))

  useEffect(() => {
    const node = grid.current
    if (!node) return
    const lane = node.children[filtered && firstLane >= 0 ? firstLane : 0]
    if (!lane) return
    const rect = lane.getBoundingClientRect()
    const frame = node.getBoundingClientRect()
    node.scrollTo({
      top: list ? node.scrollTop + rect.top - frame.top : 0,
      left: list ? 0 : node.scrollLeft + rect.left - frame.left,
    })
  }, [owner, query, tag, list, onBoard, filtered, firstLane])

  function clear() {
    setOwner(-1)
    setTag('')
    setQuery('')
  }
  function jump(next: Screen) {
    setNav(false)
    setPop('')
    setMenu(null)
    go(next)
  }
  function showOwner(id: number) {
    clear()
    setOwner(owner === id && onBoard ? -1 : id)
    jump('Board')
  }
  function openBot(id: number) {
    setNav(false)
    botChat(id)
  }
  function openEditor(task: Task, comments = false) {
    setFocusComment(comments)
    setEdit(task)
  }
  function create(stage = 0) {
    openEditor({
      id: 0,
      stage,
      title: '',
      detail: '',
      owner: owner === -1 ? me : owner,
      tag: tag || 'Frontend',
      priority: 1,
      comments: [],
    })
  }
  function nextId() {
    return project.tasks.reduce((n, task) => Math.max(n, task.id + 1), project.nextTaskId || 1)
  }
  function reveal(task: Task) {
    if (!matches(task)) clear()
    if (!onBoard) jump('Board')
    requestAnimationFrame(() => {
      grid.current?.querySelector('[data-task="' + task.id + '"]')?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
    })
  }
  function save(draft: Task) {
    setEdit(null)
    // Allocate on save, so a change in another tab cannot turn a draft into an edit.
    const old = project.tasks.find((t) => t.id === draft.id)
    if (draft.id !== 0 && !old) return
    const task = old ? draft : { ...draft, id: nextId() }
    if (task.cover === 'site' && task.stage === 3 && !project.approved) {
      approve()
      return
    }
    const next = old ? project.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...project.tasks]
    const note = !old
      ? 'created “' + task.title + '” for ' + people[task.owner]
      : old.owner !== task.owner
        ? 'assigned “' + task.title + '” to ' + people[task.owner]
        : old.stage !== task.stage
          ? 'moved “' + task.title + '” to ' + stages[task.stage]
          : 'updated “' + task.title + '”'
    log(
      {
        tasks: next,
        ...(!old ? { nextTaskId: task.id + 1 } : {}),
        ...(task.cover === 'site' && task.stage !== 3 ? { approved: false, approver: undefined } : {}),
      },
      'You ' + note,
    )
    reveal(task)
  }
  function duplicate(task: Task) {
    const copy: Task = {
      id: nextId(),
      title: ('Copy of ' + task.title).slice(0, 105),
      detail: task.detail,
      owner: task.owner,
      stage: task.stage,
      priority: task.priority,
      tag: task.tag,
      comments: [],
    }
    const next = [...project.tasks]
    next.splice(next.indexOf(task) + 1, 0, copy)
    log({ tasks: next, nextTaskId: copy.id + 1 }, 'You duplicated “' + task.title + '” as DIS-' + copy.id)
    reveal(copy)
  }
  function remove(task: Task) {
    log(
      { tasks: project.tasks.filter((t) => t.id !== task.id), nextTaskId: nextId() },
      'You deleted “' + task.title + '”',
    )
    setDeleteId(null)
  }
  function toggle(p: string) {
    setPop(pop === p ? '' : p)
  }
  function endDrag() {
    dragging.current = null
    setDrag(null)
  }
  function destination(e: DragEvent<HTMLElement>, stage: number) {
    const cards = e.currentTarget.querySelectorAll<HTMLElement>('[data-task]')
    for (const card of cards) {
      const id = Number(card.dataset.task)
      if (id === dragging.current) continue
      const { top, height } = card.getBoundingClientRect()
      if (e.clientY < top + height / 2) return { stage, before: id }
    }
    return { stage, before: null }
  }
  function drop(e: DragEvent<HTMLElement>, stage: number) {
    if (dragging.current === null) return
    e.preventDefault()
    const item = project.tasks.find((task) => task.id === dragging.current)
    const { before } = destination(e, stage)
    endDrag()
    if (!item) return
    if (item.cover === 'site' && stage === 3 && !project.approved) {
      approve()
      return
    }
    // Preserve the visible order when leaving a sorted view for manual ordering.
    const sameLane = item.stage === stage
    const next = (sameLane ? ordered : project.tasks).filter((task) => task.id !== item.id)
    const sibling = before ?? tasks.filter((task) => task.stage === stage && task.id !== item.id).at(-1)?.id
    const index = next.findIndex((task) => task.id === sibling)
    const moved = { ...item, stage }
    next.splice(index < 0 ? next.length : index + (before === null ? 1 : 0), 0, moved)
    if (sameLane) {
      const ids = (all: Task[]) =>
        all
          .filter((t) => t.stage === stage)
          .map((t) => t.id)
          .join(',')
      if (ids(ordered) === ids(next)) return
      setSort('Default')
    }
    log(
      {
        tasks: next,
        ...(item.cover === 'site' && stage !== 3 ? { approved: false, approver: undefined } : {}),
      },
      sameLane
        ? 'You reordered “' + item.title + '” in ' + stages[stage]
        : 'You moved “' + item.title + '” to ' + stages[stage],
    )
  }
  function renderTask(t: Task) {
    const count =
      t.cover === 'site'
        ? project.notes.filter((n) => !n.resolved && (n.version ?? 3) === currentVersion(project)).length
        : t.comments.length
    const name = people[t.owner] || 'Unassigned'
    return (
      <article
        className={
          'bc-card ' + (t.stage === 3 ? 'finished ' : '') + (drag?.before === t.id ? 'insert-before' : '')
        }
        data-task={t.id}
        key={t.id}
        draggable
        onDragStart={(e) => {
          setMenu(null)
          dragging.current = t.id
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', String(t.id))
        }}
        onDragEnd={endDrag}
      >
        <button className="bc-open" onClick={() => openEditor(t)} aria-label={'Edit ' + t.title} />
        <div className="bc-top">
          <span>DIS-{t.id}</span>
          <Priority value={t.priority} />
        </div>
        <IconButton
          label={'Task actions for ' + t.title}
          className="bc-actions"
          aria-expanded={menu?.id === t.id}
          onClick={(e) => setMenu(menu?.id === t.id ? null : { id: t.id, anchor: e.currentTarget })}
        >
          <Ellipsis size={17} />
        </IconButton>
        {!list && t.cover === 'site' && (
          <button className="site-thumb" aria-label="View homepage preview" onClick={() => jump('Preview')}>
            {siteAt(project).title === 'Café Flora' ? (
              <>
                Café <i>Flora</i>
              </>
            ) : (
              siteAt(project).title
            )}
          </button>
        )}
        <h3>{t.title}</h3>
        {!list && t.cover === 'palette' && (
          <div className="palette">
            {['#243d34', '#91a183', '#ebdbb9', '#d48859', '#833d30'].map((c) => (
              <i style={{ background: c }} key={c} />
            ))}
          </div>
        )}
        <button
          className={'task-tag ' + t.tag}
          title={'Filter by ' + t.tag}
          aria-pressed={tag === t.tag}
          onClick={() => setTag(tag === t.tag ? '' : t.tag)}
        >
          {t.tag}
        </button>
        {!list && t.stage === 1 && t.progress !== undefined && isBot(t.owner) && (
          <div className="bc-progress">
            <span>
              <i style={{ width: t.progress + '%' }} />
            </span>
            {t.progress}%
          </div>
        )}
        <div className="bc-owner">
          <button
            className="bc-assignee"
            title={'Filter by ' + name}
            aria-label={'Filter by ' + name}
            aria-pressed={owner === t.owner}
            onClick={() => setOwner(owner === t.owner ? -1 : t.owner)}
          >
            <Face id={t.owner} size={22} />
            <span className="bc-name">
              {name.split(' ')[0]}
              {t.owner === me ? ' (you)' : ''}
            </span>
          </button>
          {(count > 0 || t.cover === 'site') && (
            <button
              className="bc-count"
              aria-label={'View comments for ' + t.title + ' (' + count + ')'}
              onClick={() => (t.cover === 'site' ? reviewNotes() : openEditor(t, true))}
            >
              <MessageSquare size={13} />
              {count}
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <div
      className={
        'shell ' +
        (nav ? 'sidebar-open ' : '') +
        (collapsed ? 'rail-only ' : '') +
        (view === 'Preview' ? 'is-preview' : '')
      }
    >
      {nav && <button onClick={() => setNav(false)} aria-label="Close navigation" className="rail-mask" />}
      <aside className="rail">
        <button
          className="rail-brand"
          onClick={() => {
            clear()
            jump('Board')
          }}
        >
          <img src="./dispatch.svg" alt="" />
          Dispatch
        </button>
        <div className="rail-scroll">
          <div className="rail-caption">Workspace</div>
          <nav>
            <button
              aria-current={onBoard ? 'page' : undefined}
              onClick={() => {
                clear()
                jump('Board')
              }}
            >
              <Columns3 />
              Project board
            </button>
            <button aria-current={view === 'Preview' ? 'page' : undefined} onClick={() => jump('Preview')}>
              <Monitor />
              Preview
            </button>
            <button
              onClick={() => {
                setNav(false)
                chat()
              }}
            >
              <MessageSquare />
              Team chat
            </button>
            <button aria-current={view === 'Activity' ? 'page' : undefined} onClick={() => jump('Activity')}>
              <History />
              Activity
            </button>
          </nav>
          <div className="rail-group">
            <div className="rail-caption">
              AI agents<span>{bots.length}</span>
            </div>
            {bots.map((id) => {
              const busy = project.tasks.some((t) => t.stage === 1 && t.owner === id)
              return (
                <div className={'rail-agent ' + (owner === id && onBoard ? 'current' : '')} key={id}>
                  <button
                    className="agent-row"
                    onClick={() => showOwner(id)}
                    aria-pressed={owner === id && onBoard}
                    title={'Show tasks assigned to ' + people[id]}
                  >
                    <Face id={id} size={29} />
                    <span>
                      {people[id]}
                      <small>{specialties[id]}</small>
                    </span>
                    <i
                      className={busy ? 'busy' : ''}
                      aria-label={busy ? 'Working' : 'Idle'}
                      title={busy ? 'Working' : 'Idle'}
                    />
                  </button>
                  <IconButton
                    className="agent-chat"
                    label={'Chat with ' + people[id]}
                    aria-pressed={activeBot === id}
                    onClick={() => openBot(id)}
                  >
                    <MessageSquare />
                  </IconButton>
                </div>
              )
            })}
          </div>
          <div className="rail-group teammates">
            <div className="rail-caption">
              Teammates
              <button
                onClick={() => {
                  setNav(false)
                  share()
                }}
                aria-label="Show members"
                title="Invite teammates"
              >
                <Plus size={16} />
              </button>
            </div>
            {teammates.map((id) => (
              <button
                key={id}
                className={'person-row ' + (owner === id && onBoard ? 'current' : '')}
                onClick={() => showOwner(id)}
              >
                <Face id={id} />
                <span className="rail-name">{people[id]}</span>
                {specialties[id] === 'Client' && <small>Client</small>}
              </button>
            ))}
          </div>
        </div>
        <button className="rail-user" onClick={() => showOwner(me)} aria-pressed={onBoard && owner === me}>
          <Face id={me} />
          <span className="rail-name">
            {people[me]}
            <small>My tasks</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
      </aside>
      <div className="app">
        <header className="topline">
          <IconButton
            label="Toggle sidebar"
            onClick={() =>
              window.matchMedia('(max-width: 1050px)').matches || view === 'Preview'
                ? setNav(!nav)
                : setCollapsed(!collapsed)
            }
          >
            <PanelLeft />
          </IconButton>
          <span className="topline-divider" />
          {view === 'Preview' ? (
            <button className="crumb back-board" onClick={() => jump('Board')}>
              <ArrowLeft size={15} />
              Board
            </button>
          ) : (
            <button className="crumb" onClick={settings} title="Workspace settings">
              Projects
              <ChevronRight size={14} />
            </button>
          )}
          <div className="popover-anchor">
            <button className="project" onClick={() => toggle('project')} aria-expanded={pop === 'project'}>
              <span>{project.name}</span>
              <ChevronDown size={14} />
            </button>
            {pop === 'project' && (
              <Popover close={() => setPop('')}>
                <small>Workspace</small>
                <button
                  onClick={() => {
                    clear()
                    jump('Board')
                  }}
                >
                  Project board
                  <Columns3 size={15} />
                </button>
                <button onClick={share}>
                  Project members
                  <UserRoundPlus size={15} />
                </button>
                <button onClick={settings}>
                  Workspace settings
                  <Settings size={15} />
                </button>
                <button
                  onClick={() => {
                    clear()
                    reset()
                  }}
                >
                  Reset demo
                  <History size={15} />
                </button>
              </Popover>
            )}
          </div>
          <div className="header-end">
            <button aria-label="View project members" className="avatars" onClick={share}>
              {[...teammates, me].slice(0, 4).map((n) => (
                <Avatar id={n} key={n} />
              ))}
              {humans.length > 4 && <span className="extra-members">+{humans.length - 4}</span>}
            </button>
            <button className="btn share" onClick={share} aria-label="Share">
              <Share2 size={15} />
              <span>Share</span>
            </button>
            {view === 'Preview' ? (
              <button className={'btn ' + (project.approved ? 'success' : 'primary')} onClick={approve}>
                <Check size={16} />
                {project.approved ? 'Approved' : 'Approve'}
              </button>
            ) : (
              <button className="btn primary new-task" onClick={() => create()} aria-label="New task">
                <Plus size={17} />
                <span>New task</span>
              </button>
            )}
          </div>
        </header>
        {onBoard ? (
          <main className="board-area">
            <div className="board-tools">
              <h1>Project board</h1>
              <div className="searchbox">
                <Search size={16} />
                <input
                  ref={input}
                  placeholder="Search tasks"
                  aria-label="Search tasks"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setQuery('')
                  }}
                />
                {query ? (
                  <button onClick={() => setQuery('')} aria-label="Clear search">
                    <X size={14} />
                  </button>
                ) : (
                  <kbd>Ctrl K</kbd>
                )}
              </div>
              <div className="popover-anchor">
                <button
                  className={'btn filter-btn ' + (owner !== -1 || tag ? 'has' : '')}
                  onClick={() => toggle('filter')}
                  aria-expanded={pop === 'filter'}
                >
                  <Filter size={15} />
                  Filter
                </button>
                {pop === 'filter' && (
                  <Popover align="right" close={() => setPop('')}>
                    <small>Label</small>
                    {tags.map((label) => (
                      <button key={label} onClick={() => setTag(tag === label ? '' : label)}>
                        {label}
                        {tag === label && <Check size={14} />}
                      </button>
                    ))}
                    <small>Assigned to</small>
                    {[...humans, ...bots].map((i) => (
                      <button key={i} onClick={() => setOwner(owner === i ? -1 : i)}>
                        <span>{people[i]}</span>
                        {owner === i && <Check size={14} />}
                      </button>
                    ))}
                  </Popover>
                )}
              </div>
              <div className="popover-anchor">
                <button
                  className={'btn sort-btn ' + (sort !== 'Default' ? 'has' : '')}
                  onClick={() => toggle('sort')}
                  aria-label="Sort"
                  aria-expanded={pop === 'sort'}
                >
                  <ArrowDownUp size={15} />
                  <span>{sort === 'Default' ? 'Sort' : sort}</span>
                </button>
                {pop === 'sort' && (
                  <Popover align="right" close={() => setPop('')}>
                    {['Default', 'Priority', 'Newest', 'Assignee'].map((s) => (
                      <button key={s} onClick={() => setSort(s)}>
                        {s}
                        {s === sort && <Check size={15} />}
                      </button>
                    ))}
                  </Popover>
                )}
              </div>
              <span className="topline-divider" />
              <div className="layout-switch">
                <IconButton label="Board view" aria-pressed={!list} onClick={() => setList(false)}>
                  <Columns3 />
                </IconButton>
                <IconButton label="List view" aria-pressed={list} onClick={() => setList(true)}>
                  <List />
                </IconButton>
              </div>
            </div>
            {filtered && (
              <div className="filters-active">
                <span aria-live="polite">
                  {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
                  {owner !== -1 && ' · ' + people[owner]}
                  {tag && ' · ' + tag}
                </span>
                <button onClick={clear}>
                  <X size={13} />
                  Clear filters
                </button>
              </div>
            )}
            {tasks.length === 0 && (
              <div className="board-empty">
                {filtered ? <Search size={25} /> : <Columns3 size={25} />}
                <h2>{filtered ? 'No matching tasks' : 'No tasks yet'}</h2>
                <p>
                  {filtered
                    ? 'Try another search or clear the filters.'
                    : 'Create the first task for this project.'}
                </p>
                <button className="btn" onClick={filtered ? clear : () => create()}>
                  {filtered ? 'Show all tasks' : 'Create a task'}
                </button>
              </div>
            )}
            {tasks.length > 0 && (
              <div ref={grid} className={'board-grid ' + (list ? 'as-list' : '')}>
                {stages.map((stage, s) => {
                  const column = tasks.filter((t) => t.stage === s)
                  return (
                    <section
                      aria-label={stage}
                      className={'board-lane ' + (drag?.stage === s ? 'over' : '')}
                      key={stage}
                      onDragOver={(e) => {
                        if (dragging.current === null) return
                        e.preventDefault()
                        e.dataTransfer.dropEffect = 'move'
                        const next = destination(e, s)
                        if (drag?.stage !== s || drag.before !== next.before) setDrag(next)
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(null)
                      }}
                      onDrop={(e) => drop(e, s)}
                    >
                      <div className="lane-head">
                        <Status stage={s} />
                        <h2>{stage}</h2>
                        <span>{column.length}</span>
                        <IconButton label={'Add task to ' + stage} onClick={() => create(s)}>
                          <Plus />
                        </IconButton>
                      </div>
                      {column.map(renderTask)}
                      {drag?.stage === s && drag.before === null && <div className="bc-insert-end" />}
                      {column.length === 0 && !drag && (
                        <div className="lane-empty">{filtered ? 'No matches' : 'No tasks'}</div>
                      )}
                      {!list && (
                        <button className="lane-add" onClick={() => create(s)}>
                          <Plus size={15} />
                          Add task
                        </button>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </main>
        ) : (
          children
        )}
      </div>
      {menu && target && onBoard && (
        <TaskMenu anchor={menu.anchor} close={setMenu}>
          <button onClick={() => openEditor(target)}>
            <Pencil size={15} /> Edit task
          </button>
          {isBot(target.owner) && (
            <>
              <button
                title={live ? 'Send this task and project context to Codex' : 'Use the local guide'}
                onClick={() => runTask(target)}
              >
                <Play size={15} /> Run agent
              </button>
              <button onClick={() => openBot(target.owner)}>
                <MessageSquare size={15} /> Chat with {people[target.owner]}
              </button>
            </>
          )}
          {target.cover === 'site' && (
            <button onClick={reviewNotes}>
              <MessageSquare size={15} /> View feedback
            </button>
          )}
          <button onClick={() => duplicate(target)}>
            <Copy size={15} /> Duplicate
          </button>
          <small>Move to</small>
          {stages.map(
            (label, stage) =>
              stage !== target.stage && (
                <button key={label} onClick={() => save({ ...target, stage })}>
                  <Status stage={stage} /> {label}
                  {target.cover === 'site' && stage === 3 && !project.approved && <ArrowUpRight size={14} />}
                </button>
              ),
          )}
          <button className="bc-delete" onClick={() => setDeleteId(target.id)}>
            <Trash2 size={15} /> Delete task
          </button>
        </TaskMenu>
      )}
      {removing && (
        <Modal title="Delete task?" close={() => setDeleteId(null)}>
          <p className="bc-confirm">
            Delete DIS-{removing.id} “{removing.title}” and its task comments? This cannot be undone.
            {removing.cover === 'site' && ' The homepage preview and its feedback will stay available.'}
          </p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setDeleteId(null)}>
              Cancel
            </button>
            <button className="btn bc-confirm-delete" onClick={() => remove(removing)}>
              Delete task
            </button>
          </div>
        </Modal>
      )}
      {edit && (
        <TaskEditor
          live={live}
          task={edit}
          isNew={isNew}
          approved={project.approved}
          focusComment={focusComment}
          run={runTask}
          save={save}
          close={() => setEdit(null)}
          notes={() => {
            setEdit(null)
            reviewNotes()
          }}
          preview={() => {
            setEdit(null)
            jump('Preview')
          }}
        />
      )}
    </div>
  )
}
