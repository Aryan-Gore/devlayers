import { NavLink } from 'react-router-dom';
import Icon from '../common/Icon';
import './Account.css';

/** The tab-like row of links at the top of the dashboard and the admin area. items: [{ to, label, icon?, end? }] */
export default function SectionNav({ label, items }) {
  return (
    <nav className="sectionnav" aria-label={label}>
      <ul className="sectionnav__list">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink to={item.to} end={item.end} className={({ isActive }) => 'sectionnav__link' + (isActive ? ' is-active' : '')}>
              {item.icon && <Icon name={item.icon} size={16} />}
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
