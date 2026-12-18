import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
  type MouseEvent,
  type FormEvent,
} from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  Expand,
  Globe,
  Maximize,
  Menu,
  MessageSquarePlus,
  Minus,
  Minimize,
  Monitor,
  MousePointer2,
  PanelRightOpen,
  Pencil,
  Plus,
  RotateCw,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react'
import { type Pin, type Section, type Note, type Project, sections } from './model'
import { currentVersion, siteAt } from './revisions'
import { IconButton, Popover } from './ui'
import './preview.css'

type Props = {
  project: Project
  log: (change: Partial<Project>, event: string) => boolean | void
  editSite: () => void
  notes: Note[]
  selected: number | null
  version: number
  versionChange: (v: number) => void
  select: (id: number) => void
  pin: (p: Pin) => void
  focus: { section: Section; id?: number }
  expanded: boolean
  expand: () => void
  showPanel: () => void
  panelHidden: boolean
  placing: boolean
  setPlacing: (p: boolean) => void
}

const weekdayHours = '07:30 – 18:00'
const saturdayHours = '08:00 – 17:00'
const viennaClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Vienna',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function Reservations({ project, log, sunday }: Pick<Props, 'project' | 'log'> & { sunday: string }) {
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const bookings = project.bookings ?? []
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fields = new FormData(form)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const name = value('name')
    const date = value('date')
    const time = value('time')
    const party = Number(value('party'))
    const day = new Date(date + 'T12:00:00').getDay()
    const hours = day === 0 ? sunday : day === 6 ? saturdayHours : weekdayHours
    const [opening, closing] = (hours.match(/\d{1,2}:\d{2}/g) ?? []).map((t) => t.padStart(5, '0'))
    if (!name) return setError('Enter your name.')
    if (!date || !time || date + ' ' + time <= viennaClock.format(new Date()))
      return setError('Choose a future date and time in Vienna.')
    if (!opening || !closing) return setError('The café is closed that day. Choose another date.')
    if (time < opening || time >= closing)
      return setError('Choose a time during opening hours, ' + hours + '.')
    const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
    const booking = { id, name, date, time, party }
    const saved = log(
      { bookings: [booking, ...bookings] },
      'You saved a demo table request for ' + date + ' at ' + time,
    )
    if (saved === false) return setError('Could not save your request. Please try again.')
    form.reset()
    setError('')
    setMessage('Request saved in this preview. No reservation was sent.')
  }
  return (
    <div className="flora-requests">
      <p>Preview only. Requests are saved for this project. All times are in Vienna.</p>
      <form
        onSubmit={submit}
        onInput={() => {
          setError('')
          setMessage('')
        }}
      >
        <label>
          Name
          <input name="name" placeholder="Your name" required maxLength={70} />
        </label>
        <label>
          Party size
          <select name="party" defaultValue="2">
            {Array.from({ length: 8 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} {i ? 'guests' : 'guest'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input name="date" type="date" min={viennaClock.format(new Date()).slice(0, 10)} required />
        </label>
        <label>
          Time
          <input name="time" type="time" required />
        </label>
        {error && <span role="alert">{error}</span>}
        <button className="see-menu" type="submit">
          Request a table <ArrowUpRight />
        </button>
      </form>
      {message && <p role="status">{message}</p>}
      {bookings.length > 0 && (
        <ul aria-label="Saved table requests">
          {bookings.map((b) => (
            <li key={b.id}>
              <span>
                <strong>{b.name}</strong> · {b.party} {b.party === 1 ? 'guest' : 'guests'}
                <br />
                {b.date} · {b.time}
              </span>
              <button
                onClick={() => {
                  const cancelled = log(
                    { bookings: bookings.filter((old) => old.id !== b.id) },
                    'You cancelled the demo table request for ' + b.date + ' at ' + b.time,
                  )
                  setError('')
                  setMessage(
                    cancelled === false
                      ? 'Could not cancel this request. Please try again.'
                      : 'Request cancelled.',
                  )
                }}
              >
                Cancel request
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Flower() {
  return (
    <svg
      className="flora-mark"
      viewBox="0 0 42 42"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="21" cy="12.2" rx="4" ry="10" transform={'rotate(' + i * 45 + ' 21 21)'} />
      ))}
      <circle cx="21" cy="21" r="3" fill="currentColor" />
    </svg>
  )
}

export default function Preview({
  project,
  log,
  editSite,
  notes,
  selected,
  version,
  versionChange,
  select,
  pin,
  focus,
  expanded,
  expand,
  showPanel,
  panelHidden,
  placing,
  setPlacing,
}: Props) {
  const latest = currentVersion(project)
  const isLatest = version === latest
  const site = siteAt(project, version)
  const words = site.title.trim().split(/\s+/)
  const last = words.pop()
  const mark = site.title.replace(/^café\s+/i, '')
  const [revisionKey, setRevisionKey] = useState(0)
  const [device, setDevice] = useState('')
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [nav, setNav] = useState(false)
  const [popover, setPopover] = useState('')
  const [page, setPage] = useState<Section>('home')
  const [flash, setFlash] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  // Keep the selected layout intact when the available canvas is narrower than its viewport.
  const logicalWidth = device === 'Desktop' ? 960 : device === 'Tablet' ? 768 : width
  const fit = width && logicalWidth ? Math.min(1, width / logicalWidth) : 1
  const activeDevice = device || (width && width <= 630 ? 'Mobile' : 'Desktop')
  const scale = (fit * zoom) / 100

  function visit(section: Section, id?: number, animate = true): void {
    setNav(false)
    const container = wrapper.current
    if (!container) return
    const note = id && container.querySelector('[data-note="' + id + '"]')
    const target = note || container.querySelector('[data-section="' + section + '"]')
    if (!target) return visit('home', undefined, false)
    setPage(section === 'hero' ? 'home' : section)
    const rect = target.getBoundingClientRect()
    const outer = container.getBoundingClientRect()
    const delta = rect.top - outer.top
    const top =
      section === 'home' && !note ? 0 : container.scrollTop + delta - (note ? container.clientHeight / 2 : 0)
    const left = note
      ? container.scrollLeft + rect.left - outer.left - container.clientWidth / 2
      : (container.scrollWidth - container.clientWidth) / 2
    container.scrollTo({ top, left, behavior: animate ? 'smooth' : 'instant' })
  }
  function trackPage() {
    const container = wrapper.current
    if (!container) return
    const threshold = container.getBoundingClientRect().top + container.clientHeight * 0.3
    const visible = [...container.querySelectorAll<HTMLElement>('[data-section]')]
      .reverse()
      .find((node) => node.getBoundingClientRect().top <= threshold)
    const bottom = container.scrollHeight - container.scrollTop - container.clientHeight < 2
    const current = (
      bottom && container.scrollTop > 0
        ? container.querySelector<HTMLElement>('[data-section]:last-child')?.dataset.section
        : visible?.dataset.section
    ) as Section | undefined
    setPage(current && current !== 'hero' ? current : 'home')
  }
  useLayoutEffect(() => {
    const container = wrapper.current!
    const resize = new ResizeObserver(() => setWidth(container.clientWidth))
    setWidth(container.clientWidth)
    resize.observe(container)
    return () => resize.disconnect()
  }, [])
  useLayoutEffect(() => {
    visit(focus.section, focus.id, false)
  }, [focus])
  useLayoutEffect(() => {
    const container = wrapper.current
    if (container) container.scrollLeft = (container.scrollWidth - container.clientWidth) / 2
  }, [zoom, device])
  useEffect(() => () => clearTimeout(timer.current), [])
  function refresh() {
    setRevisionKey((k) => k + 1)
    setPlacing(false)
    setZoom(100)
    visit('home', undefined, false)
    setFlash(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(false), 1400)
  }
  function changeZoom(amount: number) {
    setZoom((v) => Math.min(150, Math.max(50, v + amount)))
  }
  function siteClick(e: MouseEvent) {
    if (!placing || !isLatest) return
    const region = (e.target as HTMLElement).closest('[data-section]')
    if (!region) return
    e.stopPropagation()
    e.preventDefault()
    const box = region.getBoundingClientRect()
    const pct = (pos: number, size: number) => Math.min(94, Math.max(5, (pos / size) * 100))
    pin({
      section: region.getAttribute('data-section') as Section,
      x: pct(e.clientX - box.left, box.width),
      y: pct(e.clientY - box.top, box.height),
    })
  }
  const pins = (section: Section) =>
    notes
      .filter(
        (n) =>
          (n.version ?? 3) === version &&
          n.section === section &&
          (!n.resolved || !isLatest || n.id === selected),
      )
      .map((n) => (
        <button
          className={'pin ' + (selected === n.id ? 'chosen' : '')}
          key={n.id}
          data-note={n.id}
          style={{
            left: 'clamp(6px, ' + n.x + '%, 100% - var(--pin-size) - 6px)',
            top: 'max(' + n.y + '%, var(--pin-size))',
          }}
          onClick={() => select(n.id)}
          title={n.text}
          aria-label={'Open comment ' + n.id}
        >
          <span>{n.id}</span>
        </button>
      ))
  function region(section: Section, children: ReactNode) {
    return (
      <section className={'flora-' + section} data-section={section}>
        {children}
        {pins(section)}
      </section>
    )
  }
  const menu = (['menu', 'story', 'visit'] as const).map((s) => (
    <button key={s} onClick={() => visit(s)}>
      {s === 'visit' ? 'Visit' : sections[s]}
    </button>
  ))

  return (
    <div className={'preview-wrap ' + (expanded ? 'expanded' : '')}>
      <div className="preview-toolbar">
        <div className="toolbar-start">
          <div className="popover-anchor">
            <button className="tool-text" onClick={() => setPopover(popover === 'page' ? '' : 'page')}>
              <Globe size={16} />
              <span>{page === 'home' ? 'Homepage' : sections[page]}</span>
              <ChevronDown size={14} />
            </button>
            {popover === 'page' && (
              <Popover close={() => setPopover('')}>
                {(['home', 'visit', 'menu', 'story', 'booking'] as const)
                  .filter((s) => s !== 'booking' || site.showBooking)
                  .map((section) => (
                    <button key={section} onClick={() => visit(section)}>
                      {sections[section]}
                      {page === section && <Check size={14} />}
                    </button>
                  ))}
              </Popover>
            )}
          </div>
          <span className="divider" />
          <div className="popover-anchor">
            <button
              className="tool-text versions"
              onClick={() => setPopover(popover === 'version' ? '' : 'version')}
            >
              <span className={'version-dot' + (isLatest ? '' : ' old')} />v{version}
              <ChevronDown size={14} />
            </button>
            {popover === 'version' && (
              <Popover close={() => setPopover('')}>
                <small>Version history</small>
                {Array.from({ length: latest - 1 }, (_, index) => latest - index).map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      versionChange(v)
                      visit('home', undefined, false)
                    }}
                  >
                    v{v} · {v === latest ? 'Latest' : v === 2 ? 'Before changes' : 'Previous version'}
                    {v === version && <Check size={14} />}
                  </button>
                ))}
              </Popover>
            )}
          </div>
        </div>
        <div className="devices">
          {(
            [
              ['Desktop', Monitor],
              ['Tablet', Tablet],
              ['Mobile', Smartphone],
            ] as const
          ).map(([name, Icon]) => (
            <IconButton
              key={name}
              label={name + ' preview'}
              aria-pressed={activeDevice === name}
              onClick={() => {
                setDevice(name)
                setZoom(100)
                setNav(false)
              }}
            >
              <Icon />
            </IconButton>
          ))}
        </div>
        <div className="toolbar-end">
          <button
            type="button"
            className="tool-text edit-site"
            onClick={editSite}
            aria-label="Edit"
            title={isLatest ? 'Edit website' : 'Edit a copy of this version'}
          >
            <Pencil size={15} />
            Edit
          </button>
          <IconButton
            label="Refresh preview"
            className={'refresh ' + (flash ? 'spin' : '')}
            onClick={refresh}
          >
            <RotateCw />
          </IconButton>
          <IconButton label={expanded ? 'Exit full screen' : 'Expand preview'} onClick={expand}>
            {expanded ? <Minimize /> : <Expand />}
          </IconButton>
          {!expanded && (
            <IconButton
              label="Open chat"
              className={'show-panel ' + (panelHidden ? 'visible' : '')}
              onClick={showPanel}
            >
              <PanelRightOpen />
            </IconButton>
          )}
        </div>
      </div>
      <div className={'canvas device-' + device}>
        <div className={'site-window ' + (flash ? 'flash' : '')} ref={wrapper} onScroll={trackPage}>
          <div className="preview-scale" style={{ width: zoom + '%' }}>
            <article
              key={version + '-' + revisionKey}
              className={'flora-site ' + (placing && isLatest ? 'placing' : '')}
              style={
                {
                  zoom: scale,
                  '--forest': site.color,
                  '--headline-scale': site.headlineScale,
                  '--pin-size': Math.max(28, 24 / scale) + 'px',
                  '--bottom-pad': Math.ceil(96 / scale) + 'px',
                } as CSSProperties
              }
              onClickCapture={siteClick}
              aria-label={site.title + ' website preview'}
            >
              {region(
                'home',
                <>
                  <button className="flora-wordmark" onClick={() => visit('home')}>
                    <Flower />
                    <span>{mark}</span>
                  </button>
                  <nav className={nav ? 'opened' : ''}>{menu}</nav>
                  {site.showBooking && (
                    <button className="reserve" onClick={() => visit('booking')}>
                      <span>{site.button}</span>
                      <ArrowUpRight />
                    </button>
                  )}
                  <button
                    className="flora-burger"
                    aria-label="Toggle café navigation"
                    aria-expanded={nav}
                    onClick={() => setNav(!nav)}
                  >
                    {nav ? <X /> : <Menu />}
                  </button>
                </>,
              )}
              {region(
                'hero',
                <>
                  <div className="hero-eyebrow">
                    <span />
                    {site.location}
                    <span />
                  </div>
                  <h1>
                    {words.length > 0 && words.join(' ') + ' '}
                    <em>{last}</em>
                  </h1>
                  <p>{site.tagline}</p>
                  <button className="see-menu" onClick={() => visit('menu')}>
                    {site.menuLabel} <ArrowDown />
                  </button>
                </>,
              )}
              {region(
                'visit',
                <>
                  <div className="hours">
                    <div className="eyebrow">
                      <i />
                      Visit us
                    </div>
                    <h2>Opening hours</h2>
                    <dl>
                      {[
                        ['Mon – Fri', weekdayHours],
                        ['Saturday', saturdayHours],
                        ['Sunday', site.sunday],
                      ].map(([day, h]) => (
                        <div key={day}>
                          <dt>{day}</dt>
                          <dd>{h}</dd>
                        </div>
                      ))}
                    </dl>
                    <p>Kirchengasse 12, 1070 Vienna</p>
                  </div>
                  <img
                    className="coffee-photo"
                    src="./images/flora-coffee.webp"
                    alt="Cappuccino and a fresh croissant on the café table"
                  />
                </>,
              )}
              {region(
                'menu',
                <>
                  <div className="eyebrow">From the counter</div>
                  <h2>Our menu</h2>
                  <div className="food-list">
                    {[
                      ['Espresso', '€3.20'],
                      ['Flat white', '€4.50'],
                      ['Wiener Melange', '€4.40'],
                      ['Butter croissant', '€3.40'],
                      ['Almond croissant', '€4.80'],
                      ['Apple strudel', '€5.50'],
                    ].map(([label, price]) => (
                      <div key={label}>
                        {label}
                        <span>{price}</span>
                      </div>
                    ))}
                  </div>
                </>,
              )}
              {region(
                'story',
                <>
                  <Flower />
                  <h2>Our story</h2>
                  <p>{site.story}</p>
                </>,
              )}
              {site.showBooking &&
                region(
                  'booking',
                  <>
                    <div className="eyebrow">Come sit with us</div>
                    <h2>Reserve a table</h2>
                    {isLatest ? (
                      <Reservations project={project} log={log} sunday={site.sunday} />
                    ) : (
                      <p>This version is read-only. Switch to the latest version to try the booking form.</p>
                    )}
                    <button className="flora-top" onClick={() => visit('home')}>
                      Back to top ↑
                    </button>
                  </>,
                )}
            </article>
          </div>
        </div>
        <div className="floating">
          <IconButton label="Select" aria-pressed={!placing} onClick={() => setPlacing(false)}>
            <MousePointer2 />
          </IconButton>
          <IconButton
            label="Add a comment"
            disabled={!isLatest}
            aria-pressed={placing && isLatest}
            title={isLatest ? 'Add a comment' : 'Switch to the latest version to add a comment'}
            onClick={() => setPlacing(!placing)}
          >
            <MessageSquarePlus />
          </IconButton>
          <span className="divider" />
          <IconButton label="Zoom out" disabled={zoom === 50} onClick={() => changeZoom(-10)}>
            <Minus />
          </IconButton>
          <button className="scale" title="Reset zoom" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <IconButton label="Zoom in" disabled={zoom === 150} onClick={() => changeZoom(10)}>
            <Plus />
          </IconButton>
          {zoom !== 100 && (
            <IconButton label="Fit preview" onClick={() => setZoom(100)}>
              <Maximize />
            </IconButton>
          )}
        </div>
        {flash && (
          <div className="preview-toast" role="status">
            <Check size={15} />
            Preview refreshed
          </div>
        )}
        {placing && isLatest && (
          <div className="place-tip">
            Click the page to pin a comment{' '}
            <button aria-label="Cancel comment" onClick={() => setPlacing(false)}>
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
