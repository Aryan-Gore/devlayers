import { Link } from 'react-router-dom';
import './Logo.css';

/** The stacked-layers mark. Also used as the favicon (public/favicon.svg). */
export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="8" fill="#E11D48" />
      <path d="M16 7 25 12l-9 5-9-5 9-5z" fill="#fff" />
      <path d="m7 16 9 5 9-5" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m7 20.5 9 5 9-5" stroke="#fff" strokeOpacity=".55" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo({ light = false }) {
  return (
    <Link to="/" className={'logo' + (light ? ' logo--light' : '')} aria-label="DevLayers home">
      <LogoMark />
      <span className="logo__word">
        Dev<span>Layers</span>
      </span>
    </Link>
  );
}
