import { tasks, people, specialties, type Task } from './tasks'
import type { Site } from './revisions'
export const sections = {
  home: 'Homepage',
  hero: 'Hero',
  visit: 'Opening hours',
  menu: 'Menu',
  story: 'Our story',
  booking: 'Reservations',
}
export type Section = keyof typeof sections
export type Pin = { section: Section; x: number; y: number }
export type Note = Pin & {
  id: number
  author: number
  time: string
  text: string
  resolved: boolean
  replies: string[]
  replyAuthors?: number[]
  version?: number
}
export type Booking = { id: string; name: string; date: string; time: string; party: number }
export type Member = { name: string; role: string }
export type Suggestion = { title: string; detail: string; owner: number }
export type Message = {
  text: string
  time: string
  file?: string
  data?: string
  author?: number
  channel?: number
  version?: number
  base?: number
  changes?: Partial<Site>
  suggestion?: Suggestion
  taskId?: number
  source?: string
  applied?: boolean
  id?: string
  noteId?: number
  participant?: number
  failed?: string
  created?: number
  recorded?: boolean
}
export type Project = {
  name: string
  team: Member[]
  nextTaskId?: number
  bookings: Booking[]
  revisions: Site[]
  approver?: string
  notes: Note[]
  messages: Message[]
  approved: boolean
  activity: Message[]
  tasks: Task[]
}
export type Screen = 'Board' | 'Preview' | 'Activity'
export type Panel = 'Chat' | 'Comments'
export const members = ['Lena Weber', 'Noah Kim', 'Mia Park', 'You']
export const key = 'dispatch.workspace.v2'
export const initial: Project = {
  name: 'Beyond the Terminal',
  team: people.map((name, i) => ({ name, role: specialties[i] })),
  bookings: [],
  revisions: [],
  tasks,
  notes: [
    {
      id: 1,
      section: 'hero',
      x: 77,
      y: 29,
      author: 0,
      text: 'Love the light in this photo. Could we make the headline a touch bigger?',
      time: '10:27 AM',
      resolved: false,
      replies: [],
    },
    {
      id: 2,
      section: 'visit',
      x: 43,
      y: 31,
      author: 2,
      text: 'Can you confirm the Sunday hours before we publish?',
      time: '10:28 AM',
      resolved: false,
      replies: [],
    },
  ],
  approved: false,
  messages: [],
  activity: [],
}

export function readProject(): Project {
  try {
    const saved = localStorage.getItem(key)
    if (saved) return { ...initial, ...JSON.parse(saved) }
  } catch {
    /* The in-memory preview still works in private mode. */
  }
  return initial
}

export const now = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export const messageId = () => crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
