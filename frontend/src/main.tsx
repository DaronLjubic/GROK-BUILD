import { createRoot } from 'react-dom/client'
import { useState, useEffect } from 'react'
import { Check, CircleCheck, ClipboardCheck, Copy, X } from 'lucide-react'
import Board from './Board'
import Preview from './Preview'
import Discussion from './Discussion'
import ProjectViews from './ProjectViews'
import { Avatar, Modal } from './ui'
import {
  type Project,
  type Section,
  type Screen,
  type Panel,
  type Pin,
  key,
  readProject,
  now,
  initial,
  members,
  sections,
} from './model'
import './styles.css'

type Dialog = 'share' | 'review' | 'new' | 'reset' | null

function App() {
  const [project, setProject] = useState(readProject)
  const [view, setView] = useState<Screen>('Board')
  const [panel, setPanel] = useState<Panel>('Chat')
  const [hidden, setHidden] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [teamChat, setTeamChat] = useState(false)
  const [version, setVersion] = useState(3)
  const [expanded, setExpanded] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [draft, setDraft] = useState<Pin | null>(null)
  const [text, setText] = useState('')
  const [modal, setModal] = useState<Dialog>(null)
  const [copied, setCopied] = useState(false)
  const [focus, setFocus] = useState<{ section: Section; id?: number }>({ section: 'home' })
  const [storageFailed, setStorageFailed] = useState(false)
  const openCount = project.notes.filter((n) => !n.resolved).length
  const link = window.location.href.split(/[?#]/)[0]

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(project))
    } catch {
      setStorageFailed(true)
    }
  }, [project])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || modal) return
      if (placing) setPlacing(false)
      else if (expanded) setExpanded(false)
      else {
        setDrawer(false)
        setTeamChat(false)
      }
    }
    const sync = (e: StorageEvent) => {
      if (e.key === key) setProject(readProject())
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('storage', sync)
    }
  }, [placing, expanded, modal])
  function log(change: Partial<Project>, event: string) {
    setProject((p) => ({ ...p, ...change, activity: [...p.activity, { text: event, time: now() }] }))
  }
  function changeView(next: Screen) {
    setView(next)
    setDrawer(false)
    setExpanded(false)
    setPlacing(false)
    setTeamChat(false)
  }
  function openPreview(section: Section) {
    changeView('Preview')
    setVersion(3)
    setFocus({ section })
    setModal(null)
  }
  function choose(tab: Panel) {
    setPanel(tab)
    setHidden(false)
    setDrawer(window.matchMedia('(max-width: 930px)').matches)
    setExpanded(false)
    setPlacing(false)
    if (tab === 'Chat') setSelected(null)
    else setVersion(3)
  }
  function add() {
    changeView('Preview')
    setModal(null)
    setVersion(3)
    setPlacing(true)
  }
  function select(id: number, section?: Section) {
    const location = section || project.notes.find((n) => n.id === id)?.section
    if (!location) return
    changeView('Preview')
    choose('Comments')
    setSelected(id)
    setFocus({ section: location, id })
  }
  function close() {
    setModal(null)
    setText('')
    setCopied(false)
    setDraft(null)
  }
  function reset() {
    setProject(initial)
    changeView('Board')
    setSelected(null)
    setHidden(false)
    setPanel('Chat')
    close()
  }
  function handleVersion(v: number) {
    setVersion(v)
    setSelected(null)
    setPlacing(false)
    if (v !== 3) setPanel('Chat')
  }
  function newComment(location: Pin) {
    setVersion(3)
    setDraft(location)
    setPlacing(false)
    setModal('new')
  }

  return (
    <>
      <Board
        view={view}
        project={project}
        go={(page) => (page === 'Preview' ? openPreview('home') : changeView(page))}
        share={() => setModal('share')}
        reset={() => setModal('reset')}
        approve={() => setModal('review')}
        log={log}
        chat={() => {
          choose('Chat')
          if (view !== 'Preview') setTeamChat(true)
        }}
        reviewNotes={() => {
          openPreview('home')
          choose('Comments')
        }}
      >
        <div className="screen">
          {view === 'Preview' ? (
            <main className={'workspace ' + (hidden ? 'panel-hidden ' : '') + (drawer ? 'drawer-open' : '')}>
              <Preview
                notes={project.notes}
                selected={selected}
                version={version}
                versionChange={handleVersion}
                select={select}
                pin={newComment}
                focus={focus}
                expanded={expanded}
                expand={() => setExpanded(!expanded)}
                panelHidden={hidden}
                showPanel={() => choose('Chat')}
                placing={placing}
                setPlacing={(b) => {
                  setPlacing(b)
                  if (b) setVersion(3)
                }}
              />
              {drawer && (
                <button className="scrim" aria-label="Hide discussion" onClick={() => setDrawer(false)} />
              )}
              <Discussion
                panel={panel}
                choose={choose}
                close={() => {
                  setDrawer(false)
                  setHidden(true)
                }}
                project={project}
                log={log}
                select={select}
                selected={selected}
                add={add}
                preview={openPreview}
                review={() => setModal('review')}
              />
            </main>
          ) : (
            <ProjectViews activity={project.activity} openPreview={openPreview} />
          )}
        </div>
      </Board>
      {teamChat && (
        <div className="team-chat">
          <button className="chat-scrim" onClick={() => setTeamChat(false)} aria-label="Close team chat" />
          <Discussion
            panel={panel}
            choose={choose}
            close={() => setTeamChat(false)}
            project={project}
            log={log}
            select={select}
            selected={selected}
            add={add}
            preview={openPreview}
            review={() => {
              openPreview('home')
              setModal('review')
            }}
          />
        </div>
      )}
      {storageFailed && (
        <div role="status" className="storage-warning">
          Demo changes will be lost on refresh.
        </div>
      )}

      {modal === 'share' && (
        <Modal title="Share Beyond the Terminal" close={close}>
          <p>This link opens the demo on this device. Tasks, messages and reviews stay in this browser.</p>
          <div className="share-link">
            <input
              aria-label="Workspace link"
              value={link}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link)
                  setCopied(true)
                } catch {
                  document.querySelector<HTMLInputElement>('.share-link input')?.select()
                }
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <h3>Project members</h3>
          {members.map((m, i) => (
            <div className="member" key={m}>
              <Avatar id={i} />
              {m}
              <span>{['Client', 'Project lead', 'Designer', 'Reviewer'][i]}</span>
            </div>
          ))}
        </Modal>
      )}
      {modal === 'new' && draft && (
        <Modal title={'Comment on ' + sections[draft.section]} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!text.trim()) return
              const id = project.notes.length + 1
              log(
                {
                  notes: [
                    ...project.notes,
                    { ...draft, id, text: text.trim(), author: 3, replies: [], resolved: false, time: now() },
                  ],
                },
                'You commented on ' + sections[draft.section],
              )
              close()
              select(id, draft.section)
            }}
          >
            <textarea
              autoFocus
              value={text}
              placeholder="What would you like to change?"
              onChange={(e) => setText(e.target.value)}
            />
            <div className="modal-actions">
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
              <button className="btn primary" disabled={!text.trim()}>
                Post comment
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal === 'review' && (
        <Modal title={project.approved ? 'Version 3 approved' : 'Review version 3'} close={close}>
          {version === 2 && view === 'Preview' ? (
            <>
              <p>You’re viewing the earlier homepage. Open the latest preview to review its changes.</p>
              <div className="modal-actions">
                <button className="btn primary" onClick={() => openPreview('home')}>
                  View version 3
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {project.approved
                  ? 'You signed off on this preview. Nothing has been published.'
                  : 'Review these changes before signing off on the Café Flora homepage.'}
              </p>
              <div className="checks">
                <button onClick={() => openPreview('visit')}>
                  <CircleCheck size={17} />
                  Sunday hours · 09:00–14:00
                </button>
                <button onClick={() => openPreview('booking')}>
                  <CircleCheck size={17} />
                  Reservation button opens booking section
                </button>
              </div>
              {openCount > 0 && (
                <button
                  className="open-comments"
                  onClick={() => {
                    close()
                    changeView('Preview')
                    choose('Comments')
                  }}
                >
                  {openCount} open comment{openCount === 1 ? '' : 's'} on this version
                </button>
              )}
              <p className="fine">Demo approval is saved locally. The website stays unpublished.</p>
              <div className="modal-actions">
                <button className="btn" onClick={project.approved ? close : add}>
                  {project.approved ? 'Close' : 'Add feedback'}
                </button>
                <button
                  className={'btn ' + (project.approved ? '' : 'primary')}
                  onClick={() => {
                    log(
                      {
                        approved: !project.approved,
                        tasks: project.tasks.map((t) =>
                          t.cover === 'site' ? { ...t, stage: project.approved ? 2 : 3 } : t,
                        ),
                      },
                      project.approved ? 'You reopened version 3 for review' : 'You approved version 3',
                    )
                    close()
                  }}
                >
                  {project.approved ? <X size={15} /> : <ClipboardCheck size={16} />}
                  {project.approved ? 'Reopen review' : 'Approve v3'}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
      {modal === 'reset' && (
        <Modal title="Reset demo?" close={close}>
          <p>
            This clears tasks, messages, comments and approvals you added to this local demo and restores the
            sample project.
          </p>
          <div className="modal-actions">
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button className="btn primary" onClick={reset}>
              Reset demo
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
