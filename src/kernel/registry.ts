import type { ComponentType } from 'react'

export type AppProps = { pid: number; args: Record<string, string> }

export type AppDef = {
  id: string
  title: string
  icon: string
  component: ComponentType<AppProps>
  width: number
  height: number
  singleton?: boolean
  onDesktop?: boolean
  hidden?: boolean
  description?: string
}

const apps = new Map<string, AppDef>()

export function register(...defs: AppDef[]) {
  for (const def of defs) apps.set(def.id, def)
}

export const getApp = (id: string) => apps.get(id)
export const allApps = () => [...apps.values()]
