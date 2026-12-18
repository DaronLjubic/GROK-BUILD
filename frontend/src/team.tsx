import { createContext, useContext, type ReactNode } from 'react'
import { initial, type Member } from './model'

export const isBot = (id: number) => [4, 5, 6].includes(id)
export const agentIds = ['nova', 'atlas', 'echo'] as const
const Context = createContext({ team: initial.team, me: 3 })
export function TeamProvider({ team, me, children }: { team: Member[]; me: number; children: ReactNode }) {
  return <Context.Provider value={{ team, me }}>{children}</Context.Provider>
}
export function useTeam() {
  const { team, me } = useContext(Context)
  return {
    people: team.map((m) => m.name),
    specialties: team.map((m) => m.role),
    me,
    humans: team.map((_, i) => i).filter((i) => !isBot(i)),
  }
}
