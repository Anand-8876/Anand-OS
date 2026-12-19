import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getApp } from './registry'

export const TASKBAR_HEIGHT = 53
export const TOPBAR_HEIGHT = 36

export type Snap = 'left' | 'right' | null

export type Win = {
  pid: number
  appId: string
  title: string
  x: number
  y: number
  w: number
  h: number
  z: number
  minimized: boolean
  maximized: boolean
  snapped: Snap
  args: Record<string, string>
}

type OsState = {
  windows: Win[]
  nextPid: number
  topZ: number
  focused: number | null
  wallpaper: string
  accent: string
  locked: boolean
  lock: () => void
  unlock: () => void
  launch: (appId: string, args?: Record<string, string>) => number
  close: (pid: number) => void
  focus: (pid: number) => void
  update: (pid: number, patch: Partial<Win>) => void
  minimize: (pid: number) => void
  toggleMax: (pid: number) => void
  closeAll: () => void
  setWallpaper: (id: string) => void
  setAccent: (color: string) => void
}

type Persisted = Pick<OsState, 'windows' | 'nextPid' | 'topZ' | 'focused' | 'wallpaper' | 'accent'>

const topVisible = (windows: Win[]) =>
  windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0]?.pid ?? null

export const useOs = create<OsState>()(
  persist(
    (set, get) => ({
      windows: [],
      nextPid: 100,
      topZ: 1,
      focused: null,
      wallpaper: 'grid',
      accent: '#e0315f',
      locked: true,
      lock: () => set({ locked: true }),
      unlock: () => set({ locked: false }),

      launch: (appId, args = {}) => {
        const app = getApp(appId)
        if (!app) return -1
        const s = get()
        const z = s.topZ + 1

        if (app.singleton) {
          const existing = s.windows.find((w) => w.appId === appId)
          if (existing) {
            set({
              windows: s.windows.map((w) =>
                w.pid === existing.pid ? { ...w, minimized: false, z, args: { ...w.args, ...args } } : w,
              ),
              topZ: z,
              focused: existing.pid,
            })
            return existing.pid
          }
        }

        const vw = window.innerWidth
        const vh = window.innerHeight - TASKBAR_HEIGHT - TOPBAR_HEIGHT
        const w = Math.min(app.width, vw - 24)
        const h = Math.min(app.height, vh - 24)
        const offset = (s.windows.length % 6) * 30
        const pid = s.nextPid
        const win: Win = {
          pid,
          appId,
          title: args.title ?? app.title,
          x: Math.max(12, Math.round((vw - w) / 2 - 90 + offset)),
          y: Math.max(12, Math.round((vh - h) / 2 - 50 + offset)),
          w,
          h,
          z,
          minimized: false,
          maximized: vw < 700,
          snapped: null,
          args,
        }
        set({ windows: [...s.windows, win], nextPid: pid + 1, topZ: z, focused: pid })
        return pid
      },

      close: (pid) => {
        const windows = get().windows.filter((w) => w.pid !== pid)
        set({ windows, focused: topVisible(windows) })
      },

      focus: (pid) => {
        const s = get()
        const win = s.windows.find((w) => w.pid === pid)
        if (!win) return
        if (s.focused === pid && win.z === s.topZ && !win.minimized) return
        const z = s.topZ + 1
        set({
          windows: s.windows.map((w) => (w.pid === pid ? { ...w, z, minimized: false } : w)),
          topZ: z,
          focused: pid,
        })
      },

      update: (pid, patch) =>
        set({ windows: get().windows.map((w) => (w.pid === pid ? { ...w, ...patch } : w)) }),

      minimize: (pid) => {
        const windows = get().windows.map((w) => (w.pid === pid ? { ...w, minimized: true } : w))
        set({ windows, focused: topVisible(windows) })
      },

      toggleMax: (pid) =>
        set({
          windows: get().windows.map((w) =>
            w.pid === pid ? { ...w, maximized: !(w.maximized || w.snapped), snapped: null } : w,
          ),
        }),

      closeAll: () => set({ windows: [], focused: null }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setAccent: (accent) => set({ accent }),
    }),
    {
      name: 'anandos-session',
      version: 3,
      migrate: (persisted, version) => {
        const s = persisted as Persisted
        return version < 3 ? { ...s, wallpaper: 'grid', accent: '#e0315f' } : s
      },
      partialize: (s): Persisted => ({
        windows: s.windows,
        nextPid: s.nextPid,
        topZ: s.topZ,
        focused: s.focused,
        wallpaper: s.wallpaper,
        accent: s.accent,
      }),
    },
  ),
)
