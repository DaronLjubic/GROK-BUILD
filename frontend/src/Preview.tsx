import { useState, useRef, useEffect, type ReactNode, type MouseEvent } from 'react'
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
  Plus,
  RotateCw,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react'
import { type Pin, type Section, type Note, sections } from './model'
import { IconButton, Popover } from './ui'
import './preview.css'

type Props = {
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
  const [device, setDevice] = useState('Desktop')
  const [zoom, setZoom] = useState(100)
  const [nav, setNav] = useState(false)
  const [popover, setPopover] = useState('')
  const [page, setPage] = useState<Section>('home')
  const [flash, setFlash] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)

  function visit(section: Section, id?: number, animate = true) {
    setNav(false)
    setPage(section === 'hero' ? 'home' : section)
    const container = wrapper.current
    if (!container) return
    const target = container.querySelector(
      id ? '[data-note="' + id + '"]' : '[data-section="' + section + '"]',
    )
    if (!target) return
    const delta = target.getBoundingClientRect().top - container.getBoundingClientRect().top
    const top =
      section === 'home' && !id ? 0 : container.scrollTop + delta - (id ? container.clientHeight / 2 : 0)
    container.scrollTo({ top, behavior: animate ? 'smooth' : 'instant' })
  }
  useEffect(() => {
    visit(focus.section, focus.id, false)
  }, [focus])
  useEffect(() => () => clearTimeout(timer.current), [])
  function refresh() {
    visit('home', undefined, false)
    setFlash(true)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setFlash(false), 480)
  }
  function changeZoom(amount: number) {
    setZoom((v) => Math.min(150, Math.max(50, v + amount)))
  }
  function siteClick(e: MouseEvent) {
    if (!placing) return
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
    version === 3 &&
    notes
      .filter((n) => n.section === section && !n.resolved)
      .map((n) => (
        <button
          className={'pin ' + (selected === n.id ? 'chosen' : '')}
          key={n.id}
          data-note={n.id}
          style={{ left: n.x + '%', top: n.y + '%' }}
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
                {(['home', 'visit', 'menu', 'story', 'booking'] as const).map((section) => (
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
              <span className="version-dot" />v{version}
              <ChevronDown size={14} />
            </button>
            {popover === 'version' && (
              <Popover close={() => setPopover('')}>
                <small>Version history</small>
                {[3, 2].map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      versionChange(v)
                      visit('home')
                    }}
                  >
                    v{v} · {v === 3 ? 'Latest' : 'Before changes'}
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
              aria-pressed={device === name}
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
        <div className={'site-window ' + (flash ? 'flash' : '')} ref={wrapper}>
          <article
            className={'flora-site ' + (placing ? 'placing' : '')}
            style={{ zoom: zoom / 100 }}
            onClickCapture={siteClick}
            aria-label="Café Flora website preview"
          >
            {region(
              'home',
              <>
                <button className="flora-wordmark" onClick={() => visit('home')}>
                  <Flower />
                  Flora
                </button>
                <nav className={nav ? 'opened' : ''}>{menu}</nav>
                {version === 3 && (
                  <button className="reserve" onClick={() => visit('booking')}>
                    Reserve a table
                    <ArrowUpRight />
                  </button>
                )}
                <button
                  className="flora-burger"
                  aria-label="Toggle café navigation"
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
                  Vienna, Austria
                  <span />
                </div>
                <h1>
                  Café <em>Flora</em>
                </h1>
                <p>Specialty coffee, fresh pastries &amp; slow mornings.</p>
                <button className="see-menu" onClick={() => visit('menu')}>
                  Explore menu <ArrowDown />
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
                      ['Mon – Fri', '07:30 – 18:00'],
                      ['Saturday', '08:00 – 17:00'],
                      ['Sunday', version === 3 ? '09:00 – 14:00' : 'Closed'],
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
                <p>
                  We opened Flora in Vienna’s seventh district with a small oven, a second-hand espresso
                  machine and a love of long breakfasts. We still bake each morning and brew every cup to
                  order.
                </p>
              </>,
            )}
            {region(
              'booking',
              <>
                <div className="eyebrow">Come sit with us</div>
                <h2>Reserve a table</h2>
                <p>For reservations, tell us the date, time and size of your party.</p>
                <p>hello@cafeflora.example</p>
                <button className="see-menu" onClick={() => visit('home')}>
                  Back to top ↑
                </button>
              </>,
            )}
          </article>
        </div>
        <div className="floating">
          <IconButton label="Select" aria-pressed={!placing} onClick={() => setPlacing(false)}>
            <MousePointer2 />
          </IconButton>
          <IconButton label="Add a comment" aria-pressed={placing} onClick={() => setPlacing(!placing)}>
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
        {placing && (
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
