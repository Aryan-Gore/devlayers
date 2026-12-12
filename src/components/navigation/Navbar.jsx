import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Logo from '../common/Logo';
import ThemeToggle from '../common/ThemeToggle';
import Icon from '../common/Icon';
import { NAV_LINKS } from '../../data/site';
import './Navbar.css';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Escape closes the menu.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <Logo />

        <nav id="primary-nav" className={'navbar__nav' + (open ? ' is-open' : '')} aria-label="Primary">
          <ul className="navbar__links">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} className={({ isActive }) => 'navbar__link' + (isActive ? ' is-active' : '')}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
          <Link to="/submit" className="btn btn--primary btn--sm navbar__cta">
            <Icon name="upload" size={16} />
            Submit component
          </Link>
        </nav>

        <div className="navbar__actions">
          <ThemeToggle />
          <button
            type="button"
            className="navbar__menu-btn"
            aria-expanded={open}
            aria-controls="primary-nav"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((value) => !value)}
          >
            <Icon name={open ? 'close' : 'menu'} size={20} />
          </button>
        </div>
      </div>
    </header>
  );
}
