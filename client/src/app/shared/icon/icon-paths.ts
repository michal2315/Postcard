/**
 * Every icon in Postcard, hand-drawn as SVG path data on a 24x24 grid.
 * They are drawn with strokes in the current text colour (see icon.ts).
 */
export const ICON_PATHS = {
  // Navigation
  dashboard: 'M4 4h7v9H4z M13 4h7v5h-7z M13 11h7v9h-7z M4 15h7v5H4z',
  feedback: 'M4 5h16v11H9l-5 4z',
  errors: 'M12 3 2 20h20L12 3z M12 10v4 M12 17h.01',
  sparkles: 'M10 6l1.8 5.2L17 13l-5.2 1.8L10 20l-1.8-5.2L3 13l5.2-1.8z M18 3l.9 2.1L21 6l-2.1.9L18 9l-.9-2.1L15 6l2.1-.9z',
  survey: 'M9 3h6v3H9z M7 4.5H5V21h14V4.5h-2 M8 11h8 M8 15h5',
  settings: 'M4 7h16 M4 17h16 M9 4v6 M15 14v6',

  // Feedback kinds
  bug: 'M8 9a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0z M12 9v10 M4 12h4 M16 12h4 M5 7l3 2 M19 7l-3 2 M5 18l3-2 M19 18l-3-2',
  confusing: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14 M12 17h.01',
  idea: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  other: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 12h.01',

  // Actions and misc
  'chevron-down': 'M6 9l6 6 6-6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7 M20 4v7h-7',
  close: 'M6 6l12 12 M18 6 6 18',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  list: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
  board: 'M3 5h18v14H3z M3 10h18 M9 5v14 M15 5v14',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3 M5 11h14v10H5z',
  image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4',
  check: 'M5 12l5 5 9-9',
  flag: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  crown: 'M4 8l4 4 4-7 4 7 4-4-1.5 10h-13z M5.5 21h13',
  inbox: 'M4 13l2.5-8h11L20 13v6H4z M4 13h4.5l1 2h5l1-2H20',
  'circle-dot': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  circle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  /** An open circle, like a loading ring: work under way. */
  progress: 'M21 12a9 9 0 1 1-6.22-8.56',
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M5.6 5.6l12.8 12.8',
  hourglass: 'M7 3h10 M7 21h10 M8 3c0 5 8 5 8 9s-8 4-8 9 M16 3c0 5-8 5-8 9s8 4 8 9',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M12 9v4l2.5 2 M10 2h4',
  'chevrons-up': 'M7 11l5-5 5 5 M7 18l5-5 5 5',
  equals: 'M6 9h12 M6 15h12',
  minus: 'M6 12h12',
  pencil: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  /** Arrows out to two corners: open full page. */
  expand: 'M14 4h6v6 M10 20H4v-6 M20 4l-6 6 M4 20l6-6',
  /** Arrows in from two corners: back from full page. */
  collapse: 'M4 14h6v6 M20 10h-6V4 M14 10l6-6 M10 14l-6 6',
  // Errors
  'alert-circle': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 8v5 M12 16h.01',
  'request-failed': 'M4 8h13l-3-3 M20 16H7l3 3 M4 4l16 16',
  zap: 'M13 3 5 14h6l-1 7 8-11h-6z',
  pointer: 'M6 3l13 7-5.5 1.8L11.7 18z M14 12l5 5',
  'eye-off': 'M3 3l18 18 M10.6 6.1A9 9 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.6 3.3 M6.7 7.7C4.1 9.4 2.5 12 2.5 12S6 18 12 18c1.6 0 3.1-.4 4.3-1.1 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 14.3c2 .8 3.5 2.8 3.5 5.7',
  'arrow-right': 'M5 12h14 M13 6l6 6-6 6',
  tag: 'M3 12V3h9l9 9-9 9z M7.5 7.5h.01',
  'rotate-back': 'M3 12a9 9 0 1 0 2.6-6.4L3 8 M3 3v5h5',
  'external-link': 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  puzzle: 'M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4H4a2 2 0 1 1 0-4h2V6h4z',
  database: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3z M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  flask: 'M9 3h6 M10 3v6l-5.2 9a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9V3 M7.2 15h9.6',
  queue: 'M4 6h16 M4 12h16 M4 18h10 M18 16l3 2-3 2',
  monitor: 'M3 4h18v12H3z M8 20h8 M12 16v4',
  server: 'M4 4h16v6H4z M4 14h16v6H4z M8 7h.01 M8 17h.01',
  'wifi-off': 'M3 3l18 18 M8.5 16.4a5 5 0 0 1 7 0 M5 12.9a10 10 0 0 1 4.2-2.4 M19 12.9a10 10 0 0 0-2.3-1.6 M2 9.3a15 15 0 0 1 4.4-2.8 M22 9.3A15 15 0 0 0 11 5.1 M12 20h.01',
  sort: 'M7 4v16 M3 16l4 4 4-4 M17 20V4 M13 8l4-4 4 4',
  layers: 'M12 3 2 8l10 5 10-5z M2 13l10 5 10-5',
} as const;

export type IconName = keyof typeof ICON_PATHS;
