export type Wallpaper = { id: string; name: string; css: string; rain?: boolean }

const accentMix = (pct: number) => `color-mix(in srgb, var(--accent) ${pct}%, transparent)`

export const WALLPAPERS: Wallpaper[] = [
  {
    id: 'grid',
    name: 'Neon Grid',
    css: [
      `radial-gradient(1100px 520px at 50% 108%, ${accentMix(22)}, transparent 70%)`,
      `repeating-linear-gradient(90deg, ${accentMix(7)} 0 1px, transparent 1px 64px)`,
      `repeating-linear-gradient(0deg, ${accentMix(7)} 0 1px, transparent 1px 64px)`,
      '#000',
    ].join(', '),
  },
  {
    id: 'matrix',
    name: 'Matrix',
    css: `radial-gradient(900px 600px at 50% 40%, ${accentMix(9)}, #000 70%)`,
    rain: true,
  },
  {
    id: 'neon',
    name: 'Blood Moon',
    css: 'radial-gradient(900px 600px at 15% 18%, rgba(128, 0, 32, 0.45), transparent 60%), radial-gradient(900px 650px at 85% 88%, rgba(224, 49, 95, 0.16), transparent 60%), #050102',
  },
  {
    id: 'circuit',
    name: 'Circuit',
    css: `radial-gradient(circle at 1px 1px, ${accentMix(20)} 1px, transparent 0) 0 0 / 24px 24px, radial-gradient(900px 600px at 70% 30%, ${accentMix(9)}, transparent 70%), #000`,
  },
  { id: 'void', name: 'Void', css: '#000' },
]

export const ACCENTS = ['#e0315f', '#c2185b', '#ff4d6d', '#b5122e', '#ff8fa3', '#ffb020']

export const getWallpaper = (id: string) => WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0]
