import { useRef, useState, type FormEvent } from 'react'
import { Check, Copy, Link2, UserPlus } from 'lucide-react'
import { Avatar, Modal } from './ui'
import { isBot, useTeam } from './team'
import type { Member, Project } from './model'
import './workspace-settings.css'

type Props = {
  mode: 'share' | 'settings'
  project: Project
  log: (change: Partial<Project>, event: string) => boolean | void
  close: () => void
  setMe: (id: number) => void
  room: string
  share: () => Promise<string>
  live: boolean
  localOnly?: boolean
  setLocalOnly?: (value: boolean) => void
}

function ShareLink({ room, share }: Pick<Props, 'room' | 'share'>) {
  const [created, setCreated] = useState('')
  const [creating, setCreating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const url = room ? window.location.href : created

  if (window.location.protocol === 'file:') {
    return (
      <p className="ws-info">
        This standalone copy is offline. To share a project, start the app with <code>pnpm dev</code>, open
        the local address it prints and use Share there.
      </p>
    )
  }

  async function createLink() {
    setError('')
    setCreating(true)
    try {
      const link = await share()
      if (!link) throw new Error('The server did not return a link. Please try again.')
      setCreated(link)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t create a link. Check the server and try again.')
    } finally {
      setCreating(false)
    }
  }

  async function copyLink() {
    setError('')
    setCopied(false)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      field.current?.focus()
      field.current?.select()
      setError('Use your browser’s Copy command to copy the selected link.')
    }
  }

  const localHost = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  return (
    <section aria-label="Link sharing">
      <p>
        Anyone with the link who can reach this server can edit without signing in. The server stores the
        project, team chat, files and bookings. Direct chats stay out of shared links.
      </p>
      {url ? (
        <div className="share-link">
          <input
            ref={field}
            aria-label="Workspace link"
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className="btn" onClick={copyLink}>
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      ) : (
        <button type="button" className="btn primary" onClick={createLink} disabled={creating}>
          <Link2 size={16} />
          {creating ? 'Creating link…' : 'Create shared link'}
        </button>
      )}
      {localHost && <p className="ws-hint">This address works only on this device.</p>}
      {error && (
        <p className="ws-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function Identity({
  team,
  value,
  onChange,
}: {
  team: Member[]
  value: number
  onChange: (id: number) => void
}) {
  const { humans } = useTeam()
  return (
    <label className="ws-identity">
      <Avatar id={value} />
      <span>
        Active member<small>Demo identity for this tab</small>
      </span>
      <select aria-label="Active member" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {humans.map((id) => (
          <option key={id} value={id}>
            {team[id].name}
          </option>
        ))}
      </select>
    </label>
  )
}

function normalize(value: string) {
  return value.trim().replace(/\s+/g, ' ')
}

function teamError(team: Member[]) {
  const names = new Set(['dispatch'])
  for (const { name, role } of team) {
    if (!name || !role) return 'Enter a name and a role for each member.'
    if (name.includes('@')) return 'Leave the @ symbol out of display names.'
    if (names.has(name.toLowerCase())) return 'Choose a unique name so mentions reach the right person.'
    names.add(name.toLowerCase())
  }
  return ''
}

function ShareWorkspace({ project, log, setMe, room, share }: Props) {
  const { me, humans } = useTeam()
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [error, setError] = useState('')

  function addMember(e: FormEvent) {
    e.preventDefault()
    // Member IDs correspond to array indices. Always append after the existing agents.
    const person = { name: normalize(name), role: normalize(role) }
    const team = [...project.team, person]
    const problem = teamError(team)
    if (problem) {
      setError(problem)
      return
    }
    if (log({ team }, 'You added ' + person.name + ' to the team') === false) {
      setError('Couldn’t save this member. Check browser storage and try again.')
      return
    }
    setName('')
    setRole('')
    setError('')
  }

  return (
    <>
      <ShareLink room={room} share={share} />
      <Identity team={project.team} value={me} onChange={setMe} />
      <h3>
        Project members <span className="ws-count">{humans.length}</span>
      </h3>
      <div className="ws-members">
        {humans.map((id) => (
          <div className="ws-member" key={id}>
            <Avatar id={id} />
            <strong>{project.team[id].name}</strong>
            {id === me && <small>You</small>}
            <span>{project.team[id].role}</span>
          </div>
        ))}
      </div>
      <form className="ws-add" onSubmit={addMember}>
        <label>
          Name
          <input
            required
            maxLength={60}
            placeholder="Full name"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Role
          <input
            required
            maxLength={40}
            placeholder="Designer"
            autoComplete="off"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </label>
        <button className="btn" type="submit">
          <UserPlus size={15} />
          Add member
        </button>
      </form>
      {error && (
        <p className="ws-error" role="alert">
          {error}
        </p>
      )}
      <p className="ws-hint">Adding someone creates a demo identity. No invitation is sent.</p>
    </>
  )
}

function EditWorkspace({ project, log, close, setMe, live, localOnly, setLocalOnly }: Props) {
  const { me, humans } = useTeam()
  const [identity, setIdentity] = useState(me)
  const [privateMode, setPrivateMode] = useState(!!localOnly)
  const [name, setName] = useState<string>()
  const [edits, setEdits] = useState<Record<number, Partial<Member>>>({})
  const [error, setError] = useState('')
  // Merge only edited fields so teammates added while the modal is open are preserved.
  const team = project.team.map((person, id) => (isBot(id) ? person : { ...person, ...edits[id] }))

  function editMember(id: number, patch: Partial<Member>) {
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const title = normalize(name ?? project.name)
    const members = team.map((person, id) =>
      isBot(id) ? person : { name: normalize(person.name), role: normalize(person.role) },
    )
    const problem = title ? teamError(members) : 'Enter a project name.'
    if (problem) {
      setError(problem)
      return
    }
    const change: Partial<Project> = {}
    if (title !== project.name) change.name = title
    if (members.some((m, id) => m.name !== project.team[id].name || m.role !== project.team[id].role))
      change.team = members
    if ((change.name || change.team) && log(change, 'You updated the workspace settings') === false) {
      setError('Couldn’t save workspace settings. Check browser storage and try again.')
      return
    }
    if (identity !== me) setMe(identity)
    if (privateMode !== !!localOnly) setLocalOnly?.(privateMode)
    close()
  }

  return (
    <form onSubmit={save}>
      <label className="ws-name">
        Project name
        <input
          required
          maxLength={80}
          value={name ?? project.name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <Identity team={team} value={identity} onChange={setIdentity} />
      <h3>Project members</h3>
      <div className="ws-edit">
        <div className="ws-labels" aria-hidden="true">
          <span>Name</span>
          <span>Role</span>
        </div>
        {humans.map((id, i) => (
          <div className="ws-person" key={id}>
            <Avatar id={id} />
            <input
              required
              maxLength={60}
              aria-label={'Member ' + (i + 1) + ' name'}
              value={team[id].name}
              onChange={(e) => editMember(id, { name: e.target.value })}
            />
            <input
              required
              maxLength={40}
              aria-label={'Member ' + (i + 1) + ' role'}
              value={team[id].role}
              onChange={(e) => editMember(id, { role: e.target.value })}
            />
          </div>
        ))}
      </div>
      {live && setLocalOnly && (
        <label className="ws-agent-mode">
          <span>
            Local-only agents<small>Use built-in replies without contacting the AI provider.</small>
          </span>
          <input
            role="switch"
            aria-label="Local-only agents"
            type="checkbox"
            checked={privateMode}
            onChange={(e) => setPrivateMode(e.target.checked)}
          />
        </label>
      )}
      {error && (
        <p className="ws-error" role="alert">
          {error}
        </p>
      )}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={close}>
          Cancel
        </button>
        <button className="btn primary" type="submit">
          Save changes
        </button>
      </div>
    </form>
  )
}

export default function WorkspaceSettings(props: Props) {
  const sharing = props.mode === 'share'
  return (
    <Modal title={sharing ? 'Share ' + props.project.name : 'Workspace settings'} close={props.close}>
      <div className="workspace-settings">
        {sharing ? <ShareWorkspace {...props} /> : <EditWorkspace {...props} />}
      </div>
    </Modal>
  )
}
