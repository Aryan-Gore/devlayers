import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import Logo from '../common/Logo';
import ThemeToggle from '../common/ThemeToggle';
import Icon from '../common/Icon';
import AccountMenu from './AccountMenu';
import useAuth from '../../hooks/useAuth';
import { useFavoriteIds } from '../../hooks/useFavorites';
import { accountLinks } from '../../utils/routeGuards';
import './Navbar.css';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const { user, isAuthenticated, isLoading, apiAvailable } = useAuth();
  const savedCount = useFavoriteIds().length;
  const onSaved = pathname === '/explore' && new URLSearchParams(search).get('saved') === '1';

  // Close the mobile menu on navigation.
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);

  // Escape closes the menu.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const linkClass = (active) => 'navbar__link' + (active ? ' is-active' : '');

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <Logo />

        <nav id="primary-nav" className={'navbar__nav' + (open ? ' is-open' : '')} aria-label="Primary">
          <ul className="navbar__links">
            <li>
              <NavLink to="/explore" end className={() => linkClass(pathname === '/explore' && !onSaved)}>
                Explore
              </NavLink>
            </li>
            <li>
              <NavLink to="/#categories" className={() => linkClass(false)}>Categories</NavLink>
            </li>
            <li>
              <NavLink to="/studio" className={() => linkClass(pathname.startsWith('/studio'))}>
                <Icon name="studio" size={15} />
                Studio
              </NavLink>
            </li>
            <li>
              <NavLink to="/contribute" className={() => linkClass(pathname.startsWith('/contribute'))}>Contribute</NavLink>
            </li>
            <li>
              <NavLink to="/explore?saved=1" className={() => linkClass(onSaved)}>
                <Icon name="heart" size={15} />
                Saved
                {savedCount > 0 && <span className="navbar__count" aria-label={`${savedCount} saved`}>{savedCount}</span>}
              </NavLink>
            </li>
            {isAuthenticated && accountLinks(user).map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} className={() => linkClass(pathname === link.to || pathname.startsWith(`${link.to}/`))}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="navbar__actions">
          <ThemeToggle />
          {isAuthenticated && <AccountMenu />}
          {!isAuthenticated && !isLoading && apiAvailable && (
            <div className="navbar__auth">
              <Link to="/login" className="btn btn--secondary btn--sm">Log in</Link>
              <Link to="/register" className="btn btn--primary btn--sm">Register</Link>
            </div>
          )}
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
