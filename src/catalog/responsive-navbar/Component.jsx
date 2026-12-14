import { useState } from 'react';
import './ResponsiveNavbar.css';

const LINKS = ['Product', 'Pricing', 'Docs'];

export default function ResponsiveNavbar({ brand = 'Acme' }) {
  const [open, setOpen] = useState(false);

  return (
    <nav className="dl-nav" aria-label="Main">
      <a className="dl-nav__brand" href="/">{brand}</a>
      <button
        type="button"
        className="dl-nav__toggle"
        aria-expanded={open}
        aria-controls="dl-menu"
        onClick={() => setOpen((value) => !value)}
      >
        Menu
      </button>
      <ul className={'dl-nav__links' + (open ? ' is-open' : '')} id="dl-menu">
        {LINKS.map((label) => (
          <li key={label}>
            <a href="#" onClick={() => setOpen(false)}>{label}</a>
          </li>
        ))}
        <li>
          <a className="dl-nav__cta" href="#" onClick={() => setOpen(false)}>Sign up</a>
        </li>
      </ul>
    </nav>
  );
}
