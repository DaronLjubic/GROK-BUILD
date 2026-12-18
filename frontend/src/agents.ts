import type { Message, Project } from './model'
import { now, messageId } from './model'
import { checks, currentVersion, siteAt, changesTo, type Site } from './revisions'
import { stages, type Task } from './tasks'
import { headers } from './workspace'
export const profiles: Record<
  number,
  { name: string; role: string; greeting: string; color: string; starters: string[] }
> = {
  4: {
    name: 'Nova',
    role: 'Frontend and design',
    color: '#f36b36',
    greeting:
      'I’m Nova. Every pixel has to earn its rent. Give me a screen, a line of copy or a color and I’ll tell you exactly what needs to change.',
    starters: ['Critique our homepage', 'Make the headline 10% bigger', 'What are you working on?'],
  },
  5: {
    name: 'Atlas',
    role: 'Backend and reliability',
    color: '#9260d3',
    greeting:
      'Atlas here. I plan for the moment two people click the last available seat. Give me a workflow and I’ll find the weak link.',
    starters: ['Where could booking fail?', 'Plan a backend task', 'What are you working on?'],
  },
  6: {
    name: 'Echo',
    role: 'Quality and testing',
    color: '#15876f',
    greeting:
      'I’m Echo. “It worked once” is my favorite opening argument. Show me what we’re shipping and I’ll find the test that matters.',
    starters: ['Check the current preview', 'Try to break the booking form', 'What are you working on?'],
  },
  [-1]: {
    name: 'Dispatch',
    role: 'Project lead',
    color: '#f55326',
    greeting: 'Who owns the next decision? Let’s get it on the board.',
    starters: ['What needs review?'],
  },
}
export function targets(text: string) {
  const ids: Record<string, number> = { dispatch: -1, nova: 4, atlas: 5, echo: 6 }
  return [
    ...new Set(
      [...text.matchAll(/(?<![\p{L}\p{N}_])@(dispatch|nova|atlas|echo)(?![\p{L}\p{N}_])/giu)].map(
        (m) => ids[m[1].toLowerCase()],
      ),
    ),
  ]
}
const clip = (s: string, n = 400) => s.slice(0, n)
function snapshot(p: Project, m: Message, task?: Task) {
  const v = currentVersion(p)
  const site = siteAt(p)
  return {
    project: clip(p.name),
    version: v,
    site,
    approved: p.approved,
    previewScope:
      'The preview checks form inputs, saves and cancels demo table requests in this project. It cannot confirm table availability, send emails, or reach a real booking system.',
    validation: checks(site).map((c) => (c.valid ? c.label + ' passed' : c.error)),
    tasks: p.tasks
      .slice(0, 35)
      .map((t) => ({
        id: 'DIS-' + t.id,
        title: clip(t.title, 110),
        stage: stages[t.stage],
        owner: p.team[t.owner]?.name,
      })),
    assignedTask: task && {
      id: task.id,
      title: task.title,
      detail: clip(task.detail, 1500),
      comments: task.comments.slice(-4).map((s) => clip(s)),
    },
    comments: p.notes
      .filter((n) => !n.resolved && (n.version ?? 3) === v)
      .slice(-6)
      .map((n) => ({ section: n.section, comment: clip(n.text) })),
    history: p.messages
      .filter((x) => x.channel === m.channel && (m.channel == null || (x.participant ?? 3) === m.author))
      .slice(-10)
      .map((x) => ({
        speaker: x.author === -1 ? 'Dispatch' : p.team[x.author ?? 3]?.name,
        text: clip(x.text, 820),
      })),
  }
}
export function localReply(agent: number, m: Message, p: Project, task?: Task): Partial<Message> {
  const msg = m.text.toLowerCase(),
    site = siteAt(p)
  const work = p.tasks.filter((t) => t.owner === agent && t.stage !== 3)
  const pending = p.tasks.filter((t) => t.stage === 2)
  const who = profiles[agent]
  const proposed: Partial<Site> = {}
  const color =
    msg.match(/#[a-f\d]{6}\b/)?.[0] ||
    Object.entries({
      green: '#20533c',
      blue: '#18477a',
      purple: '#60408b',
      red: '#992f27',
      black: '#19191b',
      orange: '#a53d0e',
    }).find(([name]) => msg.includes(name))?.[1]
  if (color && /button|brand|color|colour|turn|make|change/.test(msg)) proposed.color = color
  if (/headline|title|heading/.test(msg) && /bigger|larger|smaller|shrink|grow|size|increase/.test(msg)) {
    const scale = Number(msg.match(/(\d{1,2})%/)?.[1] || 10) / 100
    proposed.headlineScale = Math.min(
      1.35,
      Math.max(
        0.65,
        Number((site.headlineScale * (1 + (/shrink|smaller/.test(msg) ? -scale : scale))).toFixed(2)),
      ),
    )
  }
  const quoted = m.text.match(/["“]([^"”]{1,140})["”]/)?.[1]
  if (quoted && /change|replace|rename|set|make|say|label/.test(msg)) {
    if (/tagline|subtitle/.test(msg)) proposed.tagline = quoted
    else if (/button/.test(msg)) proposed.button = quoted
    else if (/title|headline|heading/.test(msg)) proposed.title = quoted
  }
  const times = [...msg.matchAll(/\b([01]?\d|2[0-3])(?::([0-5]\d))?\s*(am|pm)?\b/g)].map(
    (t) =>
      String(t[3] ? (Number(t[1]) % 12) + (t[3] === 'pm' ? 12 : 0) : Number(t[1])).padStart(2, '0') +
      ':' +
      (t[2] || '00'),
  )
  if (/sunday|close at|open at/.test(msg) && times.length)
    proposed.sunday =
      times.length >= 2
        ? times.slice(-2).join(' – ')
        : /open at/.test(msg)
          ? times[0] + ' – ' + (site.sunday.split(' – ')[1] || '14:00')
          : (site.sunday.split(' – ')[0] === 'Closed' ? '09:00' : site.sunday.split(' – ')[0]) +
            ' – ' +
            times[0]
  if (/closed on sunday|sunday.{0,8}closed/.test(msg)) proposed.sunday = 'Closed'
  const changes = changesTo(site, proposed)
  if (Object.keys(changes).length)
    return {
      text:
        agent === 6
          ? 'One change, one regression test. Check the mobile layout too.'
          : agent === 5
            ? 'I kept the scope narrow. Verify the values before saving.'
            : 'Here’s the cut I’d make. Compare it with the original before you sign off.',
      changes,
    }
  if (/^(hi|hey|hello|yo|good morning)[!.? ]*$/.test(msg.replace(/@\w+\s*/g, '')))
    return { text: who.greeting }
  if (/what are you|status|assigned|working on|your tasks/.test(msg))
    return {
      text: work.length
        ? 'On my desk: ' +
          work.map((t) => 'DIS-' + t.id + ' ' + t.title + ' (' + stages[t.stage] + ')').join(', ') +
          '.'
        : 'My queue is clear. Assign me a card to get started.',
    }
  if (agent === -1 || /needs review|in review/.test(msg))
    return {
      text: pending.length
        ? 'Waiting for review: ' +
          pending.map((t) => t.title + ' (' + p.team[t.owner]?.name + ')').join(', ') +
          '. Start with the highest priority and name the decision you need.'
        : 'No reviews waiting. Choose the next task from To do.',
    }
  const picks: Record<number, string> = {
    4:
      'The headline “' +
      site.title +
      '” sets the mood. The action needs to win the click. Keep “' +
      site.button +
      '” visible at phone width, then cut any line that competes with it.',
    5: 'Two guests, one table, same millisecond. Make the server reserve the slot atomically, treat retries as the same request and return the next available time on a conflict. The preview only records requests.',
    6:
      checks(site).filter((c) => c.valid).length +
      ' of 4 preview data checks pass. Try ' +
      site.sunday.split(' – ').at(-1) +
      ' on Sunday. The form must reject a booking at the exact closing time. Then try one minute earlier.',
  }
  const answer = task ? 'For DIS-' + task.id + ' “' + task.title + '”:\n' + picks[agent] : picks[agent]
  const suggest = /task|plan|create|card/.test(msg) && !task
  return {
    text: answer,
    suggestion: suggest
      ? {
          title:
            agent === 4
              ? 'Check the mobile call to action'
              : agent === 5
                ? 'Prevent duplicate reservations'
                : 'Test the closing-time boundary',
          detail: picks[agent],
          owner: agent,
        }
      : undefined,
  }
}
type Result = {
  text: string
  changes?: { field: string; value: string }[]
  taskTitle?: string
  taskDetail?: string
}
export async function answer(
  agent: number,
  m: Message,
  p: Project,
  live: boolean,
  signal: AbortSignal,
  task?: Task,
): Promise<Message> {
  const common = {
    id: messageId(),
    author: agent,
    channel: m.channel,
    participant: m.author,
    base: currentVersion(p),
    taskId: task?.id,
    noteId: m.noteId,
  }
  if (!live)
    return { ...common, text: '', ...localReply(agent, m, p, task), time: now(), source: 'Local guide' }
  const response = await fetch('/api/dispatch/chat', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({ agent, text: clip(m.text, 4200), context: snapshot(p, m, task) }),
  })
  if (!response.ok) throw Error('Chat service is unavailable')
  const result: Result = await response.json()
  const raw = Object.fromEntries(
    (result.changes || []).map(({ field, value }) => [
      field,
      field === 'headlineScale' ? Number(value) : field === 'showBooking' ? value === 'true' : value,
    ]),
  )
  const changes = changesTo(siteAt(p), raw)
  return {
    ...common,
    text: result.text,
    time: now(),
    source: 'Codex',
    changes: Object.keys(changes).length ? changes : undefined,
    suggestion: result.taskTitle?.trim()
      ? {
          title: clip(result.taskTitle.trim(), 105),
          detail: result.taskDetail || result.text,
          owner: agent < 0 ? (m.author ?? 3) : agent,
        }
      : undefined,
  }
}
