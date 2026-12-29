const dateFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const dateTimeFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/** Accepts '2026-12-10' and full ISO timestamps like '2026-12-10T08:15:30.123456Z'. Returns null when unusable. */
function toDate(value) {
  if (!value) return null;
  const text = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** '2026-12-10' or '2026-12-10T08:15:30Z' -> 'Dec 10, 2026' (UTC, so every visitor sees the same day) */
export function formatDate(iso) {
  const date = toDate(iso);
  return date ? dateFormat.format(date) : '';
}

/** '2026-12-10T08:15:30Z' -> 'Dec 10, 2026, 08:15 UTC' */
export function formatDateTime(iso) {
  const date = toDate(iso);
  return date ? `${dateTimeFormat.format(date)} UTC` : '';
}

/** pluralize(1, 'component') -> '1 component'; pluralize(3, 'component') -> '3 components' */
export function pluralize(count, noun) {
  return `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;
}

/** 'react' -> 'React' for tag display */
export function titleCase(value) {
  return value.replace(/(^|-)([a-z])/g, (_, sep, ch) => (sep ? ' ' : '') + ch.toUpperCase());
}
