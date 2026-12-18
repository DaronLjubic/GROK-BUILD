import { useState, useRef, useEffect, type ReactNode } from 'react'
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
  Ellipsis,
  Filter,
  History,
  List,
  MessageSquare,
  Monitor,
  PanelLeft,
  Plus,
  Search,
  Share2,
  UserRoundPlus,
  X,
} from 'lucide-react'
import Bot from './Bot'
import { Avatar, IconButton, Modal, Popover } from './ui'
import { type Project, type Screen } from './model'
import { stages, people, specialties, priorities, tags, type Task } from './tasks'
import './board.css'

const agentIds = ['nova', 'atlas', 'echo'] as const
function Face({ id, size = 22 }: { id: number; size?: number }) {
  return id < 4 ? <Avatar id={id} /> : <Bot id={agentIds[id - 4]} size={size} />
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
  reset: () => void
  approve: () => void
  chat: () => void
  reviewNotes: () => void
  log: (change: Partial<Project>, event: string) => void
  children: ReactNode
}

function TaskEditor({
  task,
  isNew,
  close,
  save,
  preview,
  notes,
}: {
  task: Task
  isNew: boolean
  close: () => void
  save: (t: Task) => void
  preview: () => void
  notes: () => void
}) {
  const [value, setValue] = useState(task)
  const [comment, setComment] = useState('')
  const change = (patch: Partial<Task>) => setValue({ ...value, ...patch })
  return (
    <Modal title={isNew ? 'New task' : 'DIS-' + task.id} close={close}>
      <form
        className="task-editor"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.title.trim())
            save({
              ...value,
              title: value.title.trim(),
              comments: comment.trim() ? [...value.comments, 'You · ' + comment.trim()] : value.comments,
            })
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
                {people.slice(0, 4).map((name, i) => (
                  <option value={i} key={name}>
                    {name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="AI agents">
                {people.slice(4).map((name, i) => (
                  <option value={i + 4} key={name}>
                    {name} · {specialties[i + 4]}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            Status
            <select value={value.stage} onChange={(e) => change({ stage: +e.target.value })}>
              {stages.map((s, i) => (
                <option key={s} value={i}>
                  {s}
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
        {value.owner >= 4 && (
          <div className="agent-help">
            <Face id={value.owner} size={25} />
            <span>Assigned to {people[value.owner]} in this demo. No code will run.</span>
          </div>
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

export default function Board({
  project,
  view,
  go,
  share,
  reset,
  approve,
  chat,
  reviewNotes,
  log,
  children,
}: Props) {
  const [owner, setOwner] = useState(-1)
  const [tag, setTag] = useState('')
  const [sort, setSort] = useState('Default')
  const [list, setList] = useState(false)
  const [query, setQuery] = useState('')
  const [edit, setEdit] = useState<Task | null>(null)
  const [pop, setPop] = useState('')
  const [drag, setDrag] = useState(-1)
  const [nav, setNav] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const isNew = edit && !project.tasks.some((t) => t.id === edit.id)
  const onBoard = view === 'Board'
  const filtered = owner !== -1 || tag !== '' || query.length > 0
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
  const tasks = project.tasks.filter(
    (t) =>
      (owner === -1 || t.owner === owner) &&
      (!tag || t.tag === tag) &&
      ('DIS-' + t.id + ' ' + t.title + ' ' + t.tag + ' ' + people[t.owner])
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  if (sort === 'Priority') tasks.sort((a, b) => b.priority - a.priority)
  if (sort === 'Newest') tasks.sort((a, b) => b.id - a.id)
  if (sort === 'Assignee') tasks.sort((a, b) => people[a.owner].localeCompare(people[b.owner]))
  function clear() {
    setOwner(-1)
    setTag('')
    setQuery('')
  }
  function jump(next: Screen) {
    setNav(false)
    setPop('')
    go(next)
  }
  function showOwner(id: number) {
    clear()
    setOwner(owner === id && onBoard ? -1 : id)
    jump('Board')
  }
  function create(stage = 0) {
    const id = Math.max(...project.tasks.map((t) => t.id)) + 1
    setEdit({
      id,
      stage,
      title: '',
      detail: '',
      owner: owner === -1 ? 3 : owner,
      tag: tag || 'Frontend',
      priority: 1,
      comments: [],
    })
  }
  function save(task: Task) {
    const old = project.tasks.find((t) => t.id === task.id)
    const next = old ? project.tasks.map((t) => (t.id === task.id ? task : t)) : [task, ...project.tasks]
    const note = !old
      ? 'created “' + task.title + '” for ' + people[task.owner]
      : old.owner !== task.owner
        ? 'assigned “' + task.title + '” to ' + people[task.owner]
        : old.stage !== task.stage
          ? 'moved “' + task.title + '” to ' + stages[task.stage]
          : 'updated “' + task.title + '”'
    log(
      { tasks: next, ...(task.cover === 'site' && task.stage !== 3 ? { approved: false } : {}) },
      'You ' + note,
    )
    if (!old || old.owner !== task.owner || old.tag !== task.tag) clear()
    setEdit(null)
    if (!onBoard) jump('Board')
  }
  function toggle(p: string) {
    setPop(pop === p ? '' : p)
  }
  function renderTask(t: Task) {
    const count =
      t.comments.length + (t.cover === 'site' ? project.notes.filter((n) => !n.resolved).length : 0)
    return (
      <article
        className={'bc-card ' + (t.stage === 3 ? 'finished' : '')}
        key={t.id}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', String(t.id))
        }}
        onDragEnd={() => setDrag(-1)}
      >
        <button className="bc-open" onClick={() => setEdit(t)} aria-label={'Edit ' + t.title} />
        <div className="bc-top">
          <span>DIS-{t.id}</span>
          <Priority value={t.priority} />
          <Ellipsis size={17} />
        </div>
        {!list && t.cover === 'site' && (
          <button className="site-thumb" aria-label="View homepage preview" onClick={() => jump('Preview')}>
            Café <i>Flora</i>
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
        <span className={'task-tag ' + t.tag}>{t.tag}</span>
        {!list && t.stage === 1 && t.progress && t.owner >= 4 && (
          <div className="bc-progress">
            <span>
              <i style={{ width: t.progress + '%' }} />
            </span>
            {t.progress}%
          </div>
        )}
        <div className="bc-owner">
          <Face id={t.owner} size={22} />
          <span>
            {people[t.owner].split(' ')[0]}
            {t.owner === 3 ? ' (you)' : ''}
          </span>
          {count > 0 && (
            <span className="bc-count">
              <MessageSquare size={13} />
              {count}
            </span>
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
              AI agents<span>3</span>
            </div>
            {[4, 5, 6].map((id) => {
              const busy = project.tasks.some((t) => t.stage === 1 && t.owner === id)
              return (
                <button
                  className={'agent-row ' + (owner === id && onBoard ? 'current' : '')}
                  key={id}
                  onClick={() => showOwner(id)}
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
              )
            })}
          </div>
          <div className="rail-group teammates">
            <div className="rail-caption">
              Teammates
              <button onClick={share} aria-label="Show members">
                <Plus size={16} />
              </button>
            </div>
            {[1, 2, 0].map((id) => (
              <button
                key={id}
                className={'person-row ' + (owner === id && onBoard ? 'current' : '')}
                onClick={() => showOwner(id)}
              >
                <Face id={id} />
                {people[id]}
                {id === 0 && <small>Client</small>}
              </button>
            ))}
          </div>
        </div>
        <button className="rail-user" onClick={() => showOwner(3)}>
          <Face id={3} />
          <span>
            Alex Morgan<small>My tasks</small>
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
            <span className="crumb">
              Projects
              <ChevronRight size={14} />
            </span>
          )}
          <div className="popover-anchor">
            <button className="project" onClick={() => toggle('project')}>
              Beyond the Terminal
              <ChevronDown size={14} />
            </button>
            {pop === 'project' && (
              <Popover close={() => setPop('')}>
                <small>Demo workspace</small>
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
              {[1, 2, 0, 3].map((n) => (
                <Avatar id={n} key={n} />
              ))}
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
                    {people.map((p, i) => (
                      <button key={p} onClick={() => setOwner(owner === i ? -1 : i)}>
                        {p}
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
                {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'} {owner !== -1 && ' · ' + people[owner]}{' '}
                {tag && ' · ' + tag}
                <button onClick={clear}>
                  <X size={13} />
                  Clear filters
                </button>
              </div>
            )}
            <div className={'board-grid ' + (list ? 'as-list' : '')}>
              {stages.map((stage, s) => {
                const column = tasks.filter((t) => t.stage === s)
                return (
                  <section
                    aria-label={stage}
                    className={'board-lane ' + (drag === s ? 'over' : '')}
                    key={stage}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDrag(s)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDrag(-1)
                      const id = Number(e.dataTransfer.getData('text/plain'))
                      const item = project.tasks.find((t) => t.id === id)
                      if (item && item.stage !== s) save({ ...item, stage: s })
                    }}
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
          </main>
        ) : (
          children
        )}
      </div>
      {edit && (
        <TaskEditor
          task={edit}
          isNew={!!isNew}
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
