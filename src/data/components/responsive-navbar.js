export default {
  id: 'responsive-navbar',
  name: 'Responsive Navbar',
  description: 'A navigation bar that collapses into an accessible mobile menu.',
  category: 'Navigation',
  frameworks: ['HTML', 'React'],
  tags: ['navbar', 'navigation', 'menu', 'responsive'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-04',
  featured: true,
  stats: { likes: 1530, copies: 6210 },
  dependencies: ['react'],
  docs: 'Collapses below 640px. The toggle button manages aria-expanded and the menu closes when a link is chosen.',
  code: {
    html: `<nav class="dl-nav" aria-label="Main">
  <a class="dl-nav__brand" href="#">Acme</a>
  <button class="dl-nav__toggle" type="button" aria-expanded="false" aria-controls="dl-menu">Menu</button>
  <ul class="dl-nav__links" id="dl-menu">
    <li><a href="#">Product</a></li>
    <li><a href="#">Pricing</a></li>
    <li><a href="#">Docs</a></li>
    <li><a class="dl-nav__cta" href="#">Sign up</a></li>
  </ul>
</nav>`,
    css: `.dl-nav {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  max-width: 720px;
  padding: 14px 20px;
  border: 1px solid #E5E7EB;
  border-radius: 14px;
  background: #fff;
}

.dl-nav__brand {
  font-weight: 800;
  color: #111827;
  text-decoration: none;
}

.dl-nav__links {
  display: flex;
  align-items: center;
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.dl-nav__links a {
  color: #4B5563;
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
}

.dl-nav__links a:hover {
  color: #E11D48;
}

.dl-nav__cta {
  padding: 8px 16px;
  border-radius: 8px;
  background: #E11D48;
  color: #fff !important;
}

.dl-nav__toggle {
  display: none;
  padding: 6px 12px;
  border: 1px solid #D1D5DB;
  border-radius: 8px;
  background: #fff;
  font-size: 14px;
  cursor: pointer;
}

@media (max-width: 640px) {
  .dl-nav__toggle {
    display: block;
  }

  .dl-nav__links {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    right: 0;
    display: none;
    flex-direction: column;
    align-items: stretch;
    gap: 14px;
    padding: 18px 20px;
    border: 1px solid #E5E7EB;
    border-radius: 14px;
    background: #fff;
    box-shadow: 0 12px 28px rgba(17, 24, 39, 0.1);
  }

  .dl-nav__links.is-open {
    display: flex;
  }
}`,
    javascript: `const toggle = document.querySelector('.dl-nav__toggle');
const menu = document.querySelector('.dl-nav__links');

function setOpen(open) {
  menu.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
}

toggle.addEventListener('click', () => {
  setOpen(toggle.getAttribute('aria-expanded') !== 'true');
});

menu.addEventListener('click', (event) => {
  if (event.target.closest('a')) setOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setOpen(false);
});`,
    react: `import { useState } from 'react';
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
}`,
  },
};
