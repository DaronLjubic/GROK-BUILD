import { useState, useEffect, useRef } from 'react'
import { type Project, initial, now, readProject, key } from './model'
import { isBot } from './team'

export const headers = { 'X-Dispatch': 'workspace', 'Content-Type': 'application/json' }
const roomKey = () => /^#room=([a-f0-9]{48})$/.exec(location.hash)?.[1] || ''
const publicData = (p: Project) => ({ ...p, messages: p.messages.filter((m) => m.channel == null) })
const privateChats = (p: Project) => p.messages.filter((m) => m.channel != null)
function localRead(name: string, otherwise = '') {
  try {
    return localStorage.getItem(name) ?? otherwise
  } catch {
    return otherwise
  }
}
function who() {
  try {
    return Number(sessionStorage.getItem('dispatch.identity') ?? 3)
  } catch {
    return 3
  }
}
export function useWorkspace() {
  const [room, setRoom] = useState(roomKey)
  const [project, setProject] = useState<Project>(() => (room ? initial : readProject()))
  const [identity, setIdentity] = useState(who)
  const [ready, setReady] = useState(!room)
  const [warning, setWarning] = useState('')
  const [notice, setNotice] = useState('')
  const [live, setLive] = useState(false)
  const [localOnly, setOnly] = useState(localRead('dispatch.offline') === '1')
  const me = project.team[identity] && !isBot(identity) ? identity : 3
  const current = useRef(project)
  const revision = useRef(0)
  const dirty = useRef(false)
  const sending = useRef(false)
  const saving = useRef(0)
  const active = useRef(room)
  const setMe = (i: number) => {
    setIdentity(i)
    try {
      sessionStorage.setItem('dispatch.identity', String(i))
    } catch {}
  }
  function setLocalOnly(value: boolean) {
    setOnly(value)
    try {
      localStorage.setItem('dispatch.offline', value ? '1' : '0')
    } catch {}
  }
  function display(p: Project) {
    current.current = p
    setProject(p)
  }
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4200)
    return () => clearTimeout(t)
  }, [notice])
  useEffect(() => {
    if (location.protocol !== 'file:')
      fetch('/api/dispatch/status', { headers })
        .then((r) => r.json())
        .then((data) => setLive(!!data.live))
        .catch(() => setLive(false))
    function navigate() {
      if (roomKey() !== active.current) location.reload()
    }
    function sync(e: StorageEvent) {
      if (e.key === 'dispatch.offline') setOnly(e.newValue === '1')
      if (!active.current && e.key === key) display(readProject())
      else if (active.current && e.key === key + '.private.' + active.current) {
        display({
          ...current.current,
          messages: [...publicData(current.current).messages, ...JSON.parse(e.newValue || '[]')],
        })
      }
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('hashchange', navigate)
    }
  }, [])
  function persist(p: Project, shared: string) {
    try {
      if (shared) localStorage.setItem(key + '.private.' + shared, JSON.stringify(privateChats(p)))
      else localStorage.setItem(key, JSON.stringify(p))
      return true
    } catch {
      setWarning(
        'Browser storage is full or disabled. Remove an attachment or allow site storage to save changes.',
      )
      return false
    }
  }
  function update(p: Project) {
    const token = active.current
    const data = JSON.stringify(publicData(p))
    if (new Blob([data]).size > 4200000) {
      setNotice('Workspace is full. Remove an attachment before adding more data.')
      return false
    }
    if (!persist(p, token)) return false
    if (token && data !== JSON.stringify(publicData(current.current))) {
      dirty.current = true
      saving.current++
    }
    display(p)
    if (token) void flush()
    else setWarning('')
    return true
  }
  function log(change: Partial<Project>, event: string) {
    const p = current.current
    const actor = p.team[me]?.name || 'You'
    const text = active.current || me !== 3 ? event.replace(/^You\b/, () => actor) : event
    return update({ ...p, ...change, activity: event ? [...p.activity, { text, time: now() }] : p.activity })
  }
  function accept(data: { rev: number; project: Project }) {
    const local = JSON.parse(localRead(key + '.private.' + active.current, '[]'))
    revision.current = data.rev
    display({ ...data.project, messages: [...data.project.messages, ...local] })
    setReady(true)
  }
  async function flush() {
    const token = active.current
    if (!token || sending.current || !dirty.current) return
    sending.current = true
    try {
      while (dirty.current) {
        const start = saving.current
        const result = await fetch('/api/dispatch/room', {
          method: 'PUT',
          headers: { ...headers, 'X-Room': token },
          body: JSON.stringify({ rev: revision.current, project: publicData(current.current) }),
        })
        if (result.status === 409) {
          const latest = await fetch('/api/dispatch/room', { headers: { ...headers, 'X-Room': token } })
          if (!latest.ok) throw Error()
          accept(await latest.json())
          dirty.current = false
          setNotice(
            'Another teammate just saved an update. Your last change was not saved. Please try again.',
          )
          break
        }
        if (!result.ok) throw Error()
        revision.current = (await result.json()).rev
        dirty.current = start !== saving.current
        setWarning('')
      }
    } catch {
      setWarning('Waiting for the server to save changes. Keep this tab open.')
    } finally {
      sending.current = false
    }
  }
  useEffect(() => {
    if (!room) return
    let stopped = false,
      fetching = false
    async function poll() {
      if (fetching || sending.current) return
      if (dirty.current) {
        void flush()
        return
      }
      fetching = true
      const seen = revision.current
      try {
        const response = await fetch('/api/dispatch/room', {
          headers: { ...headers, 'X-Room': room, 'X-Revision': String(seen) },
        })
        if (!response.ok) throw Error()
        const data = await response.json()
        if (stopped || seen !== revision.current || dirty.current) return
        if (data.project) accept(data)
        setWarning('')
      } catch {
        if (!stopped) setWarning('Shared workspace unavailable. Check the link or reconnect to the host.')
      } finally {
        fetching = false
      }
    }
    void poll()
    const t = setInterval(poll, 1300)
    return () => {
      stopped = true
      clearInterval(t)
    }
  }, [room])
  async function share() {
    if (active.current) return location.href
    const snapshot = current.current
    const res = await fetch('/api/dispatch/room', {
      method: 'POST',
      headers,
      body: JSON.stringify(publicData(snapshot)),
    })
    if (!res.ok) throw Error('Could not create the shared link. Check that the local server is running.')
    const { key: token } = await res.json()
    if (!/^[a-f0-9]{48}$/.test(token)) throw Error('This host does not support live sharing.')
    revision.current = 1
    active.current = token
    history.replaceState(null, '', '#room=' + token)
    setRoom(token)
    persist(current.current, token)
    if (current.current !== snapshot) {
      dirty.current = true
      void flush()
    }
    return location.href
  }
  return {
    project,
    update,
    log,
    current,
    ready,
    room,
    share,
    me,
    setMe,
    live,
    localOnly,
    setLocalOnly,
    notice,
    setNotice,
    warning,
  }
}
