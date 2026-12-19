import { useEffect, useState } from 'react'
import type { AppProps } from '../kernel/registry'
import { useOs } from '../kernel/os'

const HOME_URL = 'https://coding-round.vercel.app/'

const withScheme = (raw: string) => (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
const hostOf = (url: string) => {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

export function Browser({ pid, args }: AppProps) {
  const [url, setUrl] = useState(args.url ?? HOME_URL)
  const [address, setAddress] = useState(url)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    setAddress(url)
    useOs.getState().update(pid, { title: hostOf(url), args: { ...args, url } })
  }, [url])

  return (
    <div className="browser">
      <div className="toolbar">
        <button title="Reload" onClick={() => setReloadKey((k) => k + 1)}>⟳</button>
        <input
          className="address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && address.trim() && setUrl(withScheme(address.trim()))}
        />
        <a className="button" href={url} target="_blank" rel="noreferrer">Open in tab ↗</a>
      </div>
      <iframe
        key={`${url}-${reloadKey}`}
        className="browser-frame"
        src={url}
        title={url}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
        allow="fullscreen; autoplay"
      />
      <div className="statusbar muted">If the page stays blank, the site blocks embedding. Use “Open in tab”.</div>
    </div>
  )
}
