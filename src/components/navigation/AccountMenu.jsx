import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import Avatar from '../common/Avatar';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import './AccountMenu.css';

export const ROLE_LABELS = { USER: 'Member', MODERATOR: 'Moderator', ADMIN: 'Administrator' };

const MENU_LINKS = [
  { to: '/dashboard/profile', label: 'Profile', icon: 'userRound' },
  { to: '/dashboard/submissions', label: 'My submissions', icon: 'clipboard' },
  { to: '/dashboard/favorites', label: 'Saved components', icon: 'bookmark' },
  { to: '/dashboard/security', label: 'Security', icon: 'key' },
];

/** The signed-in person's menu in the header. Opens on click, closes on Escape, outside click and navigation. */
export default function AccountMenu() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!user) return null;

  const signOut = async () => {
    setBusy(true);
    setOpen(false);
    await logout(); // always clears the local session, even if the server could not be reached
    toast.show('You have been signed out.', { type: 'success' });
    navigate('/', { replace: true });
    setBusy(false);
  };

  return (
    <div className="account" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="account__button"
        aria-expanded={open}
        aria-controls="account-menu"
        aria-label={`Account menu for ${user.fullName}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar name={user.fullName} size={32} />
        <span className="account__name">{user.fullName}</span>
        <Icon name="chevronDown" size={14} />
      </button>

      {open && (
        <div className="account__panel" id="account-menu">
          <div className="account__who">
            <strong className="account__who-name">{user.fullName}</strong>
            <span className="account__who-sub">@{user.username}</span>
            <span className="badge badge--accent account__role">{ROLE_LABELS[user.role] ?? user.role}</span>
          </div>
          <ul className="account__list">
            {MENU_LINKS.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="account__item" onClick={() => setOpen(false)}>
                  <Icon name={link.icon} size={16} />
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <button type="button" className="account__item account__item--button" onClick={signOut} disabled={busy}>
                <Icon name="logOut" size={16} />
                Sign out
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
