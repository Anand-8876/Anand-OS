import { useOs } from './os'

export type Shortcut = {
  id: string
  title: string
  icon: string
  kind: 'project' | 'game'
  appId?: string
  url?: string
  hint?: string
}

export const PROJECTS: Shortcut[] = [
  { id: 'codearena', title: 'CodeArena', icon: 'code', kind: 'project', url: 'https://coding-round.vercel.app/', hint: 'DSA platform' },
  { id: 'resume-builder', title: 'Resume Builder', icon: 'file', kind: 'project', url: 'https://resume-builder-six-liart.vercel.app/login', hint: 'Next.js app' },
]

export const GAMES: Shortcut[] = [
  { id: 'steel-breaker', title: 'Steel Breaker', icon: 'cube', kind: 'game', url: 'https://steel-breaker.vercel.app/', hint: 'Three.js' },
  { id: 'snake', title: 'Snake', icon: 'snake', kind: 'game', appId: 'snake', hint: 'built-in' },
  { id: 'mines', title: 'Mines', icon: 'mine', kind: 'game', appId: 'mines', hint: 'built-in' },
]

export function openShortcut(s: Shortcut) {
  const { launch } = useOs.getState()
  if (s.appId) launch(s.appId)
  else if (s.url) launch('browser', { url: s.url })
}
