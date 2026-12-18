import { createRoot } from 'react-dom/client'
import { useState, useEffect } from 'react'
import { CircleAlert, CircleCheck, ClipboardCheck, X } from 'lucide-react'
import Board from './Board'
import Preview from './Preview'
import Discussion from './Discussion'
import ProjectViews from './ProjectViews'
import { Modal } from './ui'
import {
  type Section,
  type Screen,
  type Panel,
  type Pin,
  type Message,
  now,
  initial,
  sections,
} from './model'
import { useWorkspace } from './workspace'
import { useAgents } from './useAgents'
import { TeamProvider } from './team'
import { ActionContext } from './ReplyActions'
import BotChat from './BotChat'
import WorkspaceSettings from './WorkspaceSettings'
import SiteEditor from './SiteEditor'
import { currentVersion, siteAt, checks, revise, type Site } from './revisions'
import './styles.css'

type Dialog = 'share' | 'settings' | 'site' | 'review' | 'new' | 'reset' | null

function App() {
  const w = useWorkspace()
  const { project, me, log, current, setNotice } = w
  const chat = useAgents(w)
  const latest = currentVersion(project)
  const [view, setView] = useState<Screen>('Board')
  const [panel, setPanel] = useState<Panel>('Chat')
  const [hidden, setHidden] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [teamChat, setTeamChat] = useState(false)
  const [revision, setVersion] = useState<number | null>(null)
  const version = Math.min(revision ?? latest, latest)
  const [expanded, setExpanded] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [draft, setDraft] = useState<(Pin & { version: number }) | null>(null)
  const [text, setText] = useState('')
  const [modal, setModal] = useState<Dialog>(null)
  const [proposal, setProposal] = useState<Message>()
  const [reviewing, setReviewing] = useState(3)
  const [focus, setFocus] = useState<{ section: Section; id?: number }>({ section: 'home' })
  const openCount = project.notes.filter((n) => !n.resolved && (n.version ?? 3) === latest).length
  const results = checks(siteAt(project))

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return
      if (placing) setPlacing(false)
      else if (expanded) setExpanded(false)
      else {
        setDrawer(false)
        setTeamChat(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placing, expanded])

  function close() {
    setModal(null)
    setText('')
    setDraft(null)
    setProposal(undefined)
  }
  function changeView(next: Screen) {
    setView(next)
    setDrawer(false)
    setExpanded(false)
    setPlacing(false)
    setTeamChat(false)
    setSelected(null)
    chat.setAgent(null)
    close()
  }
  function openPreview(section: Section, v = currentVersion(current.current)) {
    changeView('Preview')
    setVersion(v)
    setFocus({ section })
  }
  function choose(tab: Panel) {
    setPanel(tab)
    setHidden(false)
    setDrawer(window.matchMedia('(max-width: 930px)').matches)
    setExpanded(false)
    setPlacing(false)
    if (tab === 'Chat') setSelected(null)
  }
  function add() {
    openPreview('home')
    setPlacing(true)
  }
  function select(id: number) {
    const note = current.current.notes.find((n) => n.id === id)
    if (!note) return
    openPreview(note.section, note.version ?? 3)
    choose('Comments')
    setSelected(id)
    setFocus({ section: note.section, id })
  }
  function reviewNotes() {
    openPreview('home')
    choose('Comments')
  }
  function review() {
    setReviewing(view === 'Preview' ? version : latest)
    setModal('review')
  }
  function approve() {
    const approved = !project.approved
    if (reviewing !== currentVersion(current.current)) return
    if (
      log(
        {
          approved,
          approver: approved ? project.team[me].name : undefined,
          tasks: project.tasks.map((t) => (t.cover === 'site' ? { ...t, stage: approved ? 3 : 2 } : t)),
        },
        approved ? 'You approved version ' + latest : 'You reopened version ' + latest + ' for review',
      )
    )
      close()
  }
  function reset() {
    if (!w.update(initial)) return
    chat.stopAll()
    w.setMe(3)
    changeView('Board')
    setVersion(null)
    setHidden(false)
    setPanel('Chat')
  }
  function edit(m: Message) {
    if (m.base !== latest) {
      setNotice('The website changed. Ask the agent for an updated proposal.')
      return
    }
    setProposal(m)
    setModal('site')
  }
  function save(site: Site) {
    const p = current.current
    const next = currentVersion(p) + 1
    const messages = proposal
      ? p.messages.map((m) => (m.id === proposal.id ? { ...m, applied: true, version: next } : m))
      : p.messages
    if (log({ ...revise(p, site), messages }, 'You saved version ' + next + ' for review')) {
      openPreview('home', next)
      setNotice('Version ' + next + ' saved for review.')
    }
  }
  const openVersion = (v: number) => openPreview('home', v)
  const discussion = {
    panel,
    choose,
    project,
    log,
    select,
    selected,
    add,
    preview: openPreview,
    review,
    ask: chat.ask,
    busy: chat.busy.includes(0),
    live: chat.live,
    requestChange: chat.requestChange,
    openVersion,
  }
  if (!w.ready)
    return (
      <main className="connecting" role="status">
        {w.warning || 'Opening the shared workspace…'}
        <a
          href={location.pathname}
          onClick={(e) => {
            e.preventDefault()
            location.hash = ''
          }}
        >
          Back to my board
        </a>
      </main>
    )
  return (
    <TeamProvider team={project.team} me={me}>
      <ActionContext.Provider
        value={{ open: openVersion, edit, create: chat.create, record: chat.record, retry: chat.retry }}
      >
        <Board
          view={view}
          project={project}
          go={(page) => (page === 'Preview' ? openPreview('home') : changeView(page))}
          share={() => setModal('share')}
          settings={() => setModal('settings')}
          reset={() => setModal('reset')}
          approve={review}
          log={log}
          botChat={chat.setAgent}
          activeBot={chat.agent}
          runTask={chat.runTask}
          live={chat.live}
          chat={() => {
            choose('Chat')
            if (view !== 'Preview') setTeamChat(true)
          }}
          reviewNotes={reviewNotes}
        >
          <div className="screen">
            {view === 'Preview' ? (
              <main
                className={'workspace ' + (hidden ? 'panel-hidden ' : '') + (drawer ? 'drawer-open' : '')}
              >
                <Preview
                  project={project}
                  log={log}
                  editSite={() => setModal('site')}
                  notes={project.notes}
                  selected={selected}
                  version={version}
                  versionChange={(v) => {
                    setVersion(v)
                    setSelected(null)
                    setPlacing(false)
                  }}
                  select={select}
                  pin={(pin) => {
                    setDraft({ ...pin, version })
                    setPlacing(false)
                    setModal('new')
                  }}
                  focus={focus}
                  expanded={expanded}
                  expand={() => setExpanded(!expanded)}
                  panelHidden={hidden}
                  showPanel={() => choose('Chat')}
                  placing={placing}
                  setPlacing={setPlacing}
                />
                {drawer && (
                  <button className="scrim" aria-label="Hide discussion" onClick={() => setDrawer(false)} />
                )}
                <Discussion
                  {...discussion}
                  close={() => {
                    setDrawer(false)
                    setHidden(true)
                  }}
                />
              </main>
            ) : (
              <ProjectViews
                projectName={project.name}
                activity={project.activity}
                openPreview={openPreview}
              />
            )}
          </div>
        </Board>
        {teamChat && (
          <div className="team-chat">
            <button className="chat-scrim" onClick={() => setTeamChat(false)} aria-label="Close team chat" />
            <Discussion {...discussion} close={() => setTeamChat(false)} />
          </div>
        )}
        {chat.agent != null && (
          <BotChat
            chat={chat}
            messages={project.messages}
            notice={w.warning || w.notice}
            clear={(items) => log({ messages: project.messages.filter((m) => !items.includes(m)) }, '')}
          />
        )}
        {chat.agent == null && (w.warning || w.notice) && (
          <div role="status" className="storage-warning">
            {w.warning || w.notice}
          </div>
        )}
        {(modal === 'share' || modal === 'settings') && (
          <WorkspaceSettings
            mode={modal}
            project={project}
            log={log}
            close={close}
            setMe={w.setMe}
            room={w.room}
            share={w.share}
            live={w.live}
            localOnly={w.localOnly}
            setLocalOnly={w.setLocalOnly}
          />
        )}
        {modal === 'site' && (
          <SiteEditor
            project={project}
            close={close}
            version={proposal ? latest : version}
            save={save}
            proposal={proposal?.changes}
          />
        )}
        {modal === 'new' && draft && (
          <Modal title={'Comment on ' + sections[draft.section]} close={close}>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (!text.trim() || draft.version !== latest) return
                const id = project.notes.reduce((next, n) => Math.max(next, n.id + 1), 1)
                if (
                  log(
                    {
                      notes: [
                        ...project.notes,
                        {
                          ...draft,
                          id,
                          text: text.trim(),
                          author: me,
                          replies: [],
                          resolved: false,
                          time: now(),
                        },
                      ],
                    },
                    'You commented on ' + sections[draft.section],
                  )
                )
                  select(id)
              }}
            >
              <textarea
                autoFocus
                value={text}
                maxLength={3000}
                placeholder="What would you like to change?"
                onChange={(e) => setText(e.target.value)}
              />
              {draft.version !== latest && (
                <p>A newer version is available. Open the latest preview to add a comment.</p>
              )}
              <div className="modal-actions">
                <button type="button" className="btn" onClick={close}>
                  Cancel
                </button>
                <button className="btn primary" disabled={!text.trim() || draft.version !== latest}>
                  Post comment
                </button>
              </div>
            </form>
          </Modal>
        )}
        {modal === 'review' && (
          <Modal
            title={project.approved ? 'Version ' + latest + ' approved' : 'Review version ' + latest}
            close={close}
          >
            {reviewing !== latest ? (
              <>
                <p>You’re viewing an earlier version. Open the latest preview to review its changes.</p>
                <div className="modal-actions">
                  <button className="btn primary" onClick={() => openPreview('home')}>
                    View version {latest}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  {project.approved
                    ? (project.approver || 'You') + ' signed off on this preview.'
                    : 'Check the latest preview before signing off on the homepage.'}
                </p>
                <div className="checks">
                  {results.map((c) => (
                    <button key={c.label} onClick={() => openPreview(c.section)}>
                      {c.valid ? <CircleCheck size={17} /> : <CircleAlert size={17} />}
                      {c.valid ? c.label : c.error}
                    </button>
                  ))}
                </div>
                {openCount > 0 && (
                  <button className="open-comments" onClick={reviewNotes}>
                    {openCount} open comment{openCount === 1 ? '' : 's'} on this version
                  </button>
                )}
                <p className="fine">
                  Approval is saved {w.room ? 'for everyone with this link' : 'in this browser'}. The website
                  stays unpublished.
                </p>
                <div className="modal-actions">
                  <button className="btn" onClick={project.approved ? close : add}>
                    {project.approved ? 'Close' : 'Add feedback'}
                  </button>
                  <button
                    className={'btn ' + (project.approved ? '' : 'primary')}
                    disabled={!project.approved && results.some((c) => !c.valid)}
                    onClick={approve}
                  >
                    {project.approved ? <X size={15} /> : <ClipboardCheck size={16} />}
                    {project.approved ? 'Reopen review' : 'Approve v' + latest}
                  </button>
                </div>
              </>
            )}
          </Modal>
        )}
        {modal === 'reset' && (
          <Modal title="Reset demo?" close={close}>
            <p>
              This clears your added tasks, team messages, feedback, requests, versions and approvals{' '}
              {w.room ? 'for everyone in this shared project' : 'in this browser'}. It also clears direct
              chats on this device and restores the sample project.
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
      </ActionContext.Provider>
    </TeamProvider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
