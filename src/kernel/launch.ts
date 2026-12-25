import { basename, useFs } from '../fs/vfs'
import { useOs } from './os'

export function openPath(path: string): boolean {
  const node = useFs.getState().stat(path)
  if (!node) return false
  const { launch } = useOs.getState()
  if (node.type === 'dir' && path.endsWith('.app') && node.children['manifest.json']?.type === 'file')
    launch('sandbox', { src: path, title: basename(path).replace(/\.app$/, '') })
  else if (node.type === 'dir') launch('files', { path, title: basename(path) })
  else if (path.endsWith('.app.html')) launch('sandbox', { src: path, title: basename(path).replace('.app.html', '') })
  else if (path.endsWith('.url')) launch('browser', { url: node.content.trim() })
  else launch('editor', { path, title: basename(path) })
  return true
}

export const openUrl = (url: string) => useOs.getState().launch('browser', { url })
