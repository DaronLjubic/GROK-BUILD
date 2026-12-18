import { tasks, type Task } from './tasks'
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
}
export type Message = { text: string; time: string; file?: string }
export type Project = {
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
    if (saved) return JSON.parse(saved)
  } catch {
    /* The in-memory preview still works in private mode. */
  }
  return initial
}

export const now = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
