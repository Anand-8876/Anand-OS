import { create } from 'zustand'

export type NoteKind = 'info' | 'success' | 'error'
export type Note = { id: number; title: string; body?: string; kind: NoteKind; app?: string; time: number }

type NotifyState = {
  toasts: Note[]
  history: Note[]
  unread: number
  push: (n: Omit<Note, 'id' | 'time'>) => void
  dismiss: (id: number) => void
  markRead: () => void
  clear: () => void
}

let seq = 0

export const useNotify = create<NotifyState>((set, get) => ({
  toasts: [],
  history: [],
  unread: 0,
  push: (n) => {
    const note: Note = { ...n, id: ++seq, time: Date.now() }
    set({
      toasts: [...get().toasts.slice(-3), note],
      history: [note, ...get().history].slice(0, 40),
      unread: get().unread + 1,
    })
    setTimeout(() => get().dismiss(note.id), 4500)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  markRead: () => set({ unread: 0 }),
  clear: () => set({ history: [], unread: 0 }),
}))

export const notify = (title: string, body?: string, kind: NoteKind = 'info', app?: string) =>
  useNotify.getState().push({ title, body, kind, app })
