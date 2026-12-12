import { memo } from 'react';

/**
 * One inline-SVG icon set for the whole app (no icon dependency).
 * All icons are drawn on a 24x24 grid with a 1.8px stroke.
 */
const PATHS = {
  // UI
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  sun: (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>),
  moon: (<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />),
  menu: (<path d="M4 6h16M4 12h16M4 18h16" />),
  close: (<path d="M6 6l12 12M18 6L6 18" />),
  arrowRight: (<path d="M5 12h14M13 6l6 6-6 6" />),
  arrowLeft: (<path d="M19 12H5M11 6l-6 6 6 6" />),
  copy: (<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></>),
  heart: (<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />),
  check: (<path d="m5 12 5 5L20 7" />),
  code: (<path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />),
  layers: (<><path d="m12 3 9 5-9 5-9-5 9-5z" /><path d="m3 13 9 5 9-5" /><path d="m3 17.5 9 5 9-5" /></>),
  zap: (<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />),
  shield: (<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z" />),
  sliders: (<><path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h12M20 18h0" /><circle cx="14" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>),
  users: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2A6.5 6.5 0 0 1 21.5 20" /></>),
  upload: (<path d="M12 16V4M7 9l5-5 5 5M4 20h16" />),
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>),
  // Social
  github: (<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.1-1.3-.3-2.5-1-3.5.3-1.2.3-2.4 0-3.5 0 0-1 0-3 1.5a13 13 0 0 0-8 0C6 2 5 2 5 2c-.3 1.1-.3 2.3 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.4.5-.7 1.1-.8 1.7-.2.6-.2 1.2-.2 1.8v4M9 18c-4.5 2-5-2-7-2" />),
  x: (<path d="M4 4l16 16M20 4 4 20" />),
  linkedin: (<><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" /><rect x="2" y="9" width="4" height="12" /><circle cx="4" cy="4" r="2" /></>),
  // Categories
  buttons: (<><rect x="3" y="8" width="18" height="8" rx="4" /><path d="M9 12h6" /></>),
  cards: (<><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M4 9h16M8 14h8" /></>),
  navigation: (<><rect x="3" y="4" width="18" height="6" rx="2" /><path d="M7 7h2M12 7h2M3 15h18M3 19h12" /></>),
  forms: (<><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /><path d="M7 7h5M7 17h3" /></>),
  modals: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18M7 6.5h.01M10 6.5h.01" /></>),
  loaders: (<path d="M21 12a9 9 0 1 1-6.2-8.6" />),
  tooltips: (<path d="M4 4h16v12h-7l-3 4v-4H4z" />),
  dropdowns: (<><rect x="3" y="4" width="18" height="6" rx="2" /><path d="m15 7 1.5 1.5L18 7M6 14h12M6 18h8" /></>),
  tables: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M3 15h18M9 4v16" /></>),
  dashboard: (<><rect x="3" y="3" width="8" height="10" rx="1.5" /><rect x="13" y="3" width="8" height="6" rx="1.5" /><rect x="13" y="11" width="8" height="10" rx="1.5" /><rect x="3" y="15" width="8" height="6" rx="1.5" /></>),
  animations: (<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z" />),
  background: (<path strokeWidth="3" d="M4 4h.01M12 4h.01M20 4h.01M4 12h.01M12 12h.01M20 12h.01M4 20h.01M12 20h.01M20 20h.01" />),
  hero: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 10h10M7 14h6" /></>),
  footers: (<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 15h18M7 18h4" /></>),
  charts: (<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />),
};

const FILLED = {
  star: <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9L12 2.5z" />,
};

function Icon({ name, size = 20, className, title }) {
  const filled = FILLED[name];
  const content = filled ?? PATHS[name];
  if (!content) return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {content}
    </svg>
  );
}

export default memo(Icon);
