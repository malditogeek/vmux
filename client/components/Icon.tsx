const DRAWINGS = {
  mic: 'M9 3h6v9H9z M6 10v5h12v-5 M12 15v5 M8 20h8',
  micOff: 'M9 3h6v9H9z M6 10v5h12v-5 M12 15v5 M8 20h8 M3 3l18 18',
  camera: 'M3 7h12v10H3z M15 10l6-3v10l-6-3',
  cameraOff: 'M3 7h12v10H3z M15 10l6-3v10l-6-3 M3 3l18 18',
  switchCamera: 'M3 7h4l2-2h6l2 2h4v12H3z M8.5 12a3.5 3.5 0 0 1 6-2.5 M15.5 13a3.5 3.5 0 0 1-6 2.5 M15 7.5v2.5h-2.5 M9 18.5V16h2.5',
  chat: 'M4 5h16v11H10l-4 4v-4H4z',
  send: 'M4 12h15 M13 6l6 6-6 6',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  check: 'M4 12l5 5L20 6',
  close: 'M5 5l14 14 M19 5L5 19',
  help: 'M8 9V5h8v6h-4v3 M12 18v1',
  pencil: 'M4 20v-4L16 4l4 4L8 20z M13 7l4 4',
  screen: 'M3 5h18v11H3z M8 20h8 M12 16v4 M12 13V8 M9 10.5l3-2.5 3 2.5',
  quality: 'M4 7h9 M17 7h3 M15 5v4 M4 17h3 M11 17h9 M9 15v4',
  enter: 'M14 4h6v16h-6 M4 12h11 M11 8l4 4-4 4',
  leave: 'M10 4H4v16h6 M9 12h11 M16 8l4 4-4 4',
  install: 'M12 4v11 M7 10l5 5 5-5 M4 20h16',
  share: 'M8 9H5v11h14V9h-3 M12 3v12 M8 7l4-4 4 4',
} as const

export type IconName = keyof typeof DRAWINGS

export const ICON_NAMES = Object.keys(DRAWINGS) as IconName[]

export function Icon({ name }: { name: IconName }) {
  return (
    <svg class="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
      <path d={DRAWINGS[name]} />
    </svg>
  )
}
