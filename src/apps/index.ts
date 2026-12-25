import { register } from '../kernel/registry'
import { About } from './About'
import { Assistant } from './Assistant'
import { Guestbook } from './Guestbook'
import { Browser } from './Browser'
import { DesignSystem } from './DesignSystem'
import { Editor } from './Editor'
import { Files } from './Files'
import { Mines } from './Mines'
import { Snake } from './Snake'
import { Store } from './Store'
import { SandboxHost } from './SandboxHost'
import { Settings } from './Settings'
import { TaskManager } from './TaskManager'
import { Terminal } from './Terminal'

export function installApps() {
  register(
    { id: 'about', title: 'About Me', icon: 'user', component: About, width: 760, height: 560, singleton: true, onDesktop: true },
    { id: 'assistant', title: 'Nova', icon: 'sparkle', component: Assistant, width: 520, height: 620, singleton: true, onDesktop: true },
    { id: 'files', title: 'Files', icon: 'folder', component: Files, width: 760, height: 480, onDesktop: true },
    { id: 'terminal', title: 'Terminal', icon: 'terminal', component: Terminal, width: 700, height: 440, onDesktop: true },
    { id: 'browser', title: 'Browser', icon: 'globe', component: Browser, width: 1000, height: 640, onDesktop: true },
    { id: 'store', title: 'App Store', icon: 'store', component: Store, width: 860, height: 600, singleton: true, onDesktop: true },
    { id: 'guestbook', title: 'Guestbook', icon: 'book', component: Guestbook, width: 560, height: 620, singleton: true, onDesktop: true },
    { id: 'editor', title: 'Text Editor', icon: 'file', component: Editor, width: 700, height: 480 },
    { id: 'taskmgr', title: 'Task Manager', icon: 'activity', component: TaskManager, width: 620, height: 420, singleton: true },
    { id: 'settings', title: 'Settings', icon: 'settings', component: Settings, width: 620, height: 480, singleton: true },
    { id: 'design', title: 'Design System', icon: 'grid', component: DesignSystem, width: 760, height: 560, singleton: true },
    { id: 'snake', title: 'Snake', icon: 'snake', component: Snake, width: 440, height: 560, singleton: true, hidden: true },
    { id: 'mines', title: 'Mines', icon: 'mine', component: Mines, width: 560, height: 600, singleton: true, hidden: true },
    { id: 'sandbox', title: 'Sandboxed App', icon: 'package', component: SandboxHost, width: 760, height: 500, hidden: true },
  )
}
