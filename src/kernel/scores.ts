import { HOME, useFs } from '../fs/vfs'
import { notify } from './notify'

const DIR = `${HOME}/Games`
const PATH = `${DIR}/scores.json`

export function readScores(): Record<string, number> {
  const node = useFs.getState().stat(PATH)
  if (node?.type !== 'file') return {}
  try {
    const parsed = JSON.parse(node.content)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function submitScore(key: string, value: number, better: 'high' | 'low', label: string): boolean {
  const scores = readScores()
  const prev = scores[key]
  const isBest = prev === undefined || (better === 'high' ? value > prev : value < prev)
  if (!isBest) return false
  scores[key] = value
  const fs = useFs.getState()
  fs.mkdir(DIR)
  fs.write(PATH, JSON.stringify(scores, null, 2) + '\n')
  notify('New best!', `${label}: ${value}${better === 'low' ? 's' : ''} — saved to ~/Games/scores.json`, 'success', 'games')
  return true
}
