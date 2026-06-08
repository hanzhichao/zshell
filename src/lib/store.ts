import { create } from "zustand"
import type { Group, Host, SshSession } from "./types"

interface AppStore {
  groups: Group[]
  hosts: Host[]
  selectedGroupId: string | null
  sessions: SshSession[]
  activeSessionId: string | null
  viewMode: "table" | "card"
  sidebarOpen: boolean

  setGroups: (groups: Group[]) => void
  setHosts: (hosts: Host[]) => void
  addHost: (host: Host) => void
  updateHostInStore: (id: string, updates: Partial<Host>) => void
  removeHost: (id: string) => void
  setSelectedGroup: (id: string | null) => void

  addSession: (session: SshSession) => void
  updateSession: (sessionId: string, updates: Partial<SshSession>) => void
  removeSession: (sessionId: string) => void
  setActiveSession: (id: string | null) => void

  setViewMode: (mode: "table" | "card") => void
  toggleSidebar: () => void
}

export const useStore = create<AppStore>((set) => ({
  groups: [],
  hosts: [],
  selectedGroupId: null,
  sessions: [],
  activeSessionId: null,
  viewMode: "card",
  sidebarOpen: true,

  setGroups: (groups) => set({ groups }),
  setHosts: (hosts) => set({ hosts }),
  addHost: (host) => set((s) => ({ hosts: [...s.hosts, host] })),
  updateHostInStore: (id, updates) =>
    set((s) => ({ hosts: s.hosts.map((h) => (h.id === id ? { ...h, ...updates } : h)) })),
  removeHost: (id) => set((s) => ({ hosts: s.hosts.filter((h) => h.id !== id) })),
  setSelectedGroup: (id) => set({ selectedGroupId: id }),

  addSession: (session) =>
    set((s) => ({
      sessions: [...s.sessions, session],
      activeSessionId: session.sessionId,
    })),
  updateSession: (sessionId, updates) =>
    set((s) => ({
      sessions: s.sessions.map((sess) =>
        sess.sessionId === sessionId ? { ...sess, ...updates } : sess,
      ),
    })),
  removeSession: (sessionId) =>
    set((s) => {
      const rest = s.sessions.filter((sess) => sess.sessionId !== sessionId)
      return {
        sessions: rest,
        activeSessionId:
          s.activeSessionId === sessionId ? (rest[rest.length - 1]?.sessionId ?? null) : s.activeSessionId,
      }
    }),
  setActiveSession: (id) => set({ activeSessionId: id }),

  setViewMode: (mode) => set({ viewMode: mode }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}))
