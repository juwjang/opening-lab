/** Line icons drawn for this app on a 24px grid; the stroke follows the text colour (see .icon in controls.css). */
const svg = (body: string) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  chart: svg('<path d="M4 4v16h16M8.5 16v-4M12.5 16V8M16.5 16v-6"/>'),
  king: svg('<path d="M12 3v5M10 5h4M7 20h10M8.5 20c0-3.5-2.5-5-2.5-8a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 3-2.5 4.5-2.5 8"/>'),
  puzzle: svg('<path d="M4 8h4.5a2.5 2.5 0 1 1 5 0H18v3.5a2.5 2.5 0 1 1 0 5V20H4z"/>'),
  robot: svg('<rect x="5" y="8" width="14" height="11" rx="2.5"/><path d="M12 8V4.5M9.5 13v1M14.5 13v1M2.5 13v2M21.5 13v2"/><circle cx="12" cy="3.5" r="1"/>'),
  save: svg('<path d="M12 4v10M8 10.5l4 4 4-4M5 19.5h14"/>'),
  info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.5v.01"/>'),
  undo: svg('<path d="M8.5 5l-4 4 4 4M4.5 9H14a5 5 0 0 1 0 10h-3"/>'),
  restart: svg('<path d="M6 5v14M19 5.5v13L9.5 12z"/>'),
  flag: svg('<path d="M5.5 21V4M5.5 4.5h12l-2.5 4 2.5 4h-12"/>'),
  bulb: svg('<path d="M8.5 14.5a6 6 0 1 1 7 0V17h-7zM10 20.5h4"/>'),
  eye: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>'),
  retry: svg('<path d="M5 12a7 7 0 1 0 2.3-5.2M6.8 2.8l.5 4 4-.5"/>'),
  next: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  star: svg('<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>'),
  first: svg('<path d="M6 5v14M18 5l-7 7 7 7"/>'),
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  forward: svg('<path d="M9 5l7 7-7 7"/>'),
  book: svg('<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>'),
  thumb: svg('<g fill="currentColor" stroke="none"><rect x="2.5" y="10" width="4.5" height="10.5" rx="1"/><path d="M8.8 10.2l3.4-7.2c1.9 0 3.3 1.4 3.3 3.2v3h3.9a2.2 2.2 0 0 1 2.2 2.6l-1.2 6.9a2.2 2.2 0 0 1-2.2 1.8H8.8z"/></g>'),
  // Move-class badge marks: solid or heavy so they read inside a 13px circle, and drawn on the grid's centre so they sit mid-circle.
  bestStar: svg('<path fill="currentColor" stroke="none" d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"/>'),
  check: svg('<path stroke-width="3.2" d="M5 12.6l4.6 4.6L19 7.4"/>'),
  cross: svg('<path stroke-width="3.2" d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  last: svg('<path d="M18 5v14M6 5l7 7-7 7"/>'),
  question: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.8 2.1c-.9.6-1.4 1.2-1.4 2.3M12 17v.01"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
} as const;
export type IconName = keyof typeof ICONS;

/** Markup for a button that shows only an icon; the name is read by screen readers and shown on hover. */
export const iconButton = (cls: string, icon: keyof typeof ICONS, label: string, attrs = ""): string =>
  `<button type="button" class="${cls} icon-button" aria-label="${label}" title="${label}" ${attrs}>${ICONS[icon]}</button>`;
