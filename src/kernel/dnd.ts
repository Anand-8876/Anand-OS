import type { DragEvent } from 'react'
import { FsError, basename, dirname, join, prettyPath, uniqueName, useFs } from '../fs/vfs'
import { notify } from './notify'

export const DND_MIME = 'application/x-anandos-path'
const MAX_IMPORT = 512 * 1024
const TEXT_EXT = /\.(txt|md|markdown|json|csv|tsv|js|jsx|ts|tsx|html|htm|css|scss|xml|svg|yml|yaml|toml|ini|log|py|java|c|cpp|h|go|rs|rb|php|sh|sql|url)$/i

export function startDrag(e: DragEvent, path: string) {
  e.dataTransfer.setData(DND_MIME, path)
  e.dataTransfer.setData('text/plain', prettyPath(path))
  e.dataTransfer.effectAllowed = 'copyMove'
}

export const acceptsDrop = (e: DragEvent) => {
  const types = Array.from(e.dataTransfer.types)
  return types.includes(DND_MIME) || types.includes('Files')
}

export function onDragOverTarget(e: DragEvent) {
  if (!acceptsDrop(e)) return false
  e.preventDefault()
  e.stopPropagation()
  e.dataTransfer.dropEffect = Array.from(e.dataTransfer.types).includes('Files') || e.ctrlKey || e.altKey ? 'copy' : 'move'
  return true
}

const splitName = (name: string) => {
  const m = name.match(/^(.+?)((?:\.app)?\.[^.]+)?$/)
  return { base: m?.[1] ?? name, ext: m?.[2] ?? '' }
}

const freeTarget = (destDir: string, name: string) => {
  if (!useFs.getState().stat(join(destDir, name))) return join(destDir, name)
  const { base, ext } = splitName(name)
  return join(destDir, uniqueName(destDir, `${base} copy`, ext))
}

async function importFiles(files: FileList, destDir: string) {
  let imported = 0
  const skipped: string[] = []
  for (const file of Array.from(files)) {
    const textual = file.type.startsWith('text/') || file.type === 'application/json' || TEXT_EXT.test(file.name)
    if (!textual || file.size > MAX_IMPORT) {
      skipped.push(file.name)
      continue
    }
    useFs.getState().write(freeTarget(destDir, file.name), await file.text())
    imported++
  }
  if (imported) notify('Imported', `${imported} file${imported > 1 ? 's' : ''} into ${prettyPath(destDir)}`, 'success', 'files')
  if (skipped.length)
    notify('Skipped', `${skipped.join(', ')} — only text files up to 512 KB can be imported`, 'error', 'files')
}

export async function dropInto(e: DragEvent, destDir: string) {
  e.preventDefault()
  e.stopPropagation()
  const fs = useFs.getState()
  if (fs.stat(destDir)?.type !== 'dir') return
  const src = e.dataTransfer.getData(DND_MIME)
  try {
    if (src) {
      const copy = e.ctrlKey || e.altKey
      if (src === destDir || destDir.startsWith(src + '/')) throw new FsError('cannot move a folder into itself')
      if (dirname(src) === destDir && !copy) return
      const target = freeTarget(destDir, basename(src))
      if (copy) fs.copy(src, target)
      else fs.move(src, target)
      return
    }
    if (e.dataTransfer.files.length) await importFiles(e.dataTransfer.files, destDir)
  } catch (err) {
    notify('Drop failed', err instanceof Error ? err.message : String(err), 'error', 'files')
  }
}
