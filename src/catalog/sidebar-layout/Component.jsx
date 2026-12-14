import { useState } from 'react';
import './SidebarLayout.css';

const LINKS = ['Overview', 'Projects', 'Reports', 'Settings'];

export default function SidebarLayout({ brand = 'Acme', links = LINKS, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [current, setCurrent] = useState(links[0]);

  return (
    <div className={'dl-shell' + (collapsed ? ' is-collapsed' : '')}>
      <aside className="dl-shell__side" id="dl-side" aria-label="Sidebar">
        <strong className="dl-shell__brand">{brand}</strong>
        <nav className="dl-shell__nav" aria-label="App">
          {links.map((link) => (
            <a
              key={link}
              href="#"
              aria-current={current === link ? 'page' : undefined}
              onClick={(event) => {
                event.preventDefault();
                setCurrent(link);
              }}
            >
              {link}
            </a>
          ))}
        </nav>
      </aside>
      <div className="dl-shell__main">
        <header className="dl-shell__top">
          <button
            type="button"
            className="dl-shell__toggle"
            aria-expanded={!collapsed}
            aria-controls="dl-side"
            onClick={() => setCollapsed((value) => !value)}
          >
            Menu
          </button>
          <span className="dl-shell__title">{current}</span>
        </header>
        <section className="dl-shell__content">
          {children ?? (
            <>
              <h3>Welcome back</h3>
              <p>Your content goes here. The sidebar collapses to give the page more room.</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
