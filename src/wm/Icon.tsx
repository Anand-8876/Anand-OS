const PATHS: Record<string, string> = {
  terminal: 'm5 7 5 5-5 5m8 0h6',
  folder: 'M3 7V5h7l2 3h9v12H3Zm0 1h18',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-3a8 8 0 0 1 16 0v3',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3a19 19 0 0 1 0 18 19 19 0 0 1 0-18Z',
  file: 'M14 3H5v18h14V8Zm0 0v6h5M8 13h8m-8 4h6',
  settings: 'm12 3 2 3 4-1 1 4 3 3-3 2-1 4-4-1-2 4-2-4-4 1-1-4-3-2 3-3 1-4 4 1ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  activity: 'M2 12h5l3-8 4 16 3-8h5',
  grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  search: 'm21 21-5-5m2-7A7 7 0 1 1 4 9a7 7 0 0 1 14 0Z',
  bell: 'M5 17h14l-2-3V9A5 5 0 0 0 7 9v5Zm5 3h4',
  lock: 'M5 10h14v11H5Zm3 0V6a4 4 0 0 1 8 0v4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  external: 'M14 3h7v7m0-7L10 14m-2-9H3v16h16v-5',
  close: 'm6 6 12 12M6 18 18 6',
  package: 'M21 8 12 3 3 8v8l9 5 9-5ZM3 8l9 5 9-5M12 13v8',
  notes: 'M5 3h14v18H5ZM9 7h6M9 11h6M9 15h4',
  flask: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 14h9',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13',
  edit: 'm4 20 4-1 11-11-3-3L5 16Zm10-13 3 3',
  up: 'M12 19V5m-6 6 6-6 6 6',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1m2 4a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  home: 'M3 11 12 4l9 7v9H3Zm6 9v-6h6v6',
  monitor: 'M3 4h18v12H3Zm6 16h6m-3-4v4',
  disk: 'M3 12h18M5 5h14l2 7v7H3v-7ZM7 16h.01',
  rocket: 'M12 15 9 12c1-5 4-8 10-9-1 6-4 9-9 10Zm-3-3-4 1 2-4h4m2 6-1 4 4-2v-4M6 18l-2 2',
  save: 'M5 3h11l3 3v15H5Zm3 0v5h7V3M8 21v-7h8v7',
  gamepad: 'M6 9h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-1a4 4 0 0 1 4-4Zm2 2v3m-1.5-1.5h3M15 12h.01M17.5 13.5h.01',
  snake: 'M3 17h6a3 3 0 0 0 3-3v-4a3 3 0 0 1 3-3h4M19 7h.01',
  mine: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-4v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1M7.7 16.3l-2.1 2.1',
  cube: 'M12 3 4 7.5v9L12 21l8-4.5v-9ZM4 7.5l8 4.5 8-4.5M12 12v9',
  code: 'm8 8-4 4 4 4m8-8 4 4-4 4m-2-10-4 12',
  flag: 'M5 21V4h11l-2 4 2 4H5',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z',
  store: 'M4 9h16l-1 12H5ZM8 9V7a4 4 0 0 1 8 0v2',
  calc: 'M5 3h14v18H5Zm3 4h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01',
  timer: 'M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-12v4l3 2M9 2h6',
  brush: 'M3 21c3 0 5-1.5 5-4a3 3 0 0 0-3-3c-2 0-2 2-2 7Zm5-6L20 3l1 1L9 16',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4Zm16 0h-4a3 3 0 0 0-2 .8M20 4v14h-6a2 2 0 0 0-2 2',
}

export const hasIcon = (name: string) => name in PATHS

export function Icon({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  const d = PATHS[name]
  if (!d)
    return (
      <span className={`icon icon-glyph ${className}`} style={{ fontSize: size * 0.85, width: size, height: size }} aria-hidden="true">
        {name}
      </span>
    )
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`icon ${className}`}
    >
      <path d={d} />
    </svg>
  )
}
