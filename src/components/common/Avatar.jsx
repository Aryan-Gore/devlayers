import { useState } from 'react';
import cx from '../../utils/cx';
import './Avatar.css';

/** Two letters from a name ("Ada Lovelace" -> "AL"). Never empty. */
export function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = Array.from(parts[0])[0] ?? '?';
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : '';
  return `${first}${last}`.toUpperCase();
}

const isHttpsUrl = (value) => {
  try {
    return new URL(value).protocol === 'https:'; // profiles only accept https pictures; anything else is never requested
  } catch {
    return false;
  }
};

/**
 * A round avatar. Shows the picture when the person gave an https address and it loads; otherwise initials.
 * The picture is fetched by the viewer's browser from a third-party address, so it is sent without a Referer
 * header and loaded lazily. The header's account menu uses initials only (no third-party request on every page).
 */
export default function Avatar({ name, src, size = 40, className }) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed && isHttpsUrl(src);
  return (
    <span className={cx('avatar', className)} style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden="true">
      {showImage ? (
        <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}
