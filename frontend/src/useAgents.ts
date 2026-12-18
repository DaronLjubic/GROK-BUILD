import { useRef, useState } from 'react'
import { answer, targets, profiles } from './agents'
import { now, sections, messageId, type Message, type Note } from './model'
import { currentVersion } from './revisions'
import { isBot } from './team'
import type { Task } from './tasks'
import type { useWorkspace } from './workspace'

export function useAgents(w: ReturnType<typeof useWorkspace>) {
  const { me, current, log, setNotice } = w
  const live = w.live && !w.localOnly
  const pending = useRef(new Map<number, AbortController>())
  const [busy, setBusy] = useState<number[]>([])
  const [agent, setAgent] = useState<number | null>(null)
  function stopAll() {
    for (const request of pending.current.values()) request.abort()
    pending.current.clear()
    setBusy([])
  }
  function ask(input: Message, task?: Task, only?: number) {
    const key = input.channel ?? 0
    if (pending.current.has(key)) {
      setNotice('Wait for this reply or stop it first.')
      return false
    }
    const ids = only != null ? [only] : input.channel != null ? [input.channel] : targets(input.text)
    const p = current.current
    const msg: Message = {
      ...input,
      author: me,
      id: messageId(),
      participant: me,
      taskId: task?.id,
      time: now(),
    }
    if (!log({ messages: [...p.messages, msg] }, key ? '' : 'You sent a project message')) return false
    if (!ids.length) return true
    const controller = new AbortController()
    pending.current.set(key, controller)
    setBusy([...pending.current.keys()])
    async function send(id: number) {
      let result: Message
      try {
        result = await answer(id, msg, p, live, controller.signal, task)
      } catch {
        result = {
          id: messageId(),
          author: id,
          time: now(),
          participant: me,
          channel: msg.channel,
          taskId: task?.id,
          noteId: msg.noteId,
          failed: msg.text,
          text: controller.signal.aborted
            ? 'Reply stopped.'
            : 'I couldn’t connect to Codex. Please retry, or switch to local guides in Settings.',
        }
      }
      const latest = current.current
      if (pending.current.get(key) !== controller || !latest.messages.some((m) => m.id === msg.id)) return
      log({ messages: [...latest.messages, result] }, '')
    }
    void Promise.all(ids.map(send)).finally(() => {
      if (pending.current.get(key) === controller) {
        pending.current.delete(key)
        setBusy([...pending.current.keys()])
      }
    })
    return true
  }
  function runTask(t: Task) {
    if (!isBot(t.owner)) return
    setAgent(t.owner)
    ask(
      {
        channel: t.owner,
        time: now(),
        text:
          'Work on DIS-' +
          t.id +
          ' — ' +
          t.title +
          '. Give me a concrete result for this card and flag anything that still needs a decision.',
      },
      t,
    )
  }
  function requestChange(note: Note) {
    setAgent(4)
    const source = 'v' + (note.version ?? 3) + ' · ' + sections[note.section]
    ask({
      channel: 4,
      time: now(),
      noteId: note.id,
      text:
        'Propose an edit to the current website (v' +
        currentVersion(current.current) +
        ') for this feedback from ' +
        source +
        ': “' +
        note.text +
        '”' +
        (note.replies.length ? '\nThread: ' + note.replies.join(' / ') : ''),
    })
  }
  function retry(m: Message) {
    if (m.failed)
      ask(
        { channel: m.channel, time: now(), text: m.failed, noteId: m.noteId },
        current.current.tasks.find((t) => t.id === m.taskId),
        m.author,
      )
  }
  function record(m: Message) {
    const p = current.current
    const task = p.tasks.find((t) => t.id === m.taskId)
    if (!task) {
      setNotice('That task was removed.')
      return
    }
    const comment = profiles[m.author!].name + ' · ' + m.text
    log(
      {
        tasks: p.tasks.map((t) => (t === task ? { ...task, comments: [...task.comments, comment] } : t)),
        messages: p.messages.map((r) => (r.id === m.id ? { ...r, recorded: true } : r)),
      },
      'You added a reply to DIS-' + task.id,
    )
  }
  function create(m: Message) {
    const p = current.current
    if (!m.suggestion) return
    const id = p.tasks.reduce((n, t) => Math.max(n, t.id + 1), p.nextTaskId || 1)
    const owner = m.suggestion.owner
    const task: Task = {
      ...m.suggestion,
      tag: isBot(owner) ? ['Frontend', 'Backend', 'Testing'][owner - 4] : 'Content',
      id,
      stage: 0,
      priority: 1,
      comments: [],
    }
    log(
      {
        tasks: [task, ...p.tasks],
        nextTaskId: id + 1,
        messages: p.messages.map((r) => (r.id === m.id ? { ...r, created: id } : r)),
      },
      'You created “' + task.title + '”',
    )
  }
  return {
    agent,
    setAgent,
    ask,
    busy,
    stop: (id: number) => pending.current.get(id)?.abort(),
    stopAll,
    runTask,
    requestChange,
    retry,
    record,
    create,
    live,
  }
}
