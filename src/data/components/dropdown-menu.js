export default {
  id: 'dropdown-menu',
  name: 'Dropdown Menu',
  description: 'A click-to-open action menu that closes on outside click or Escape.',
  category: 'Dropdowns',
  frameworks: ['HTML', 'React'],
  tags: ['dropdown', 'menu', 'actions', 'popover'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-11-11',
  featured: false,
  stats: { likes: 886, copies: 3510 },
  dependencies: ['react'],
  docs: 'The trigger exposes aria-expanded and aria-haspopup. Choosing an item closes the menu and returns focus to the trigger.',
  code: {
    html: `<div class="dl-dd">
  <button class="dl-dd__trigger" type="button" aria-haspopup="true" aria-expanded="false">
    Options <span aria-hidden="true">&#9662;</span>
  </button>
  <ul class="dl-dd__menu" role="menu" hidden>
    <li role="none"><button role="menuitem" type="button">Edit</button></li>
    <li role="none"><button role="menuitem" type="button">Duplicate</button></li>
    <li role="none"><button role="menuitem" type="button">Archive</button></li>
    <li role="none"><button role="menuitem" type="button" class="is-danger">Delete</button></li>
  </ul>
</div>`,
    css: `.dl-dd {
  position: relative;
  display: inline-block;
}

.dl-dd__trigger {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid #D1D5DB;
  border-radius: 10px;
  background: #fff;
  font-weight: 600;
  cursor: pointer;
}

.dl-dd__trigger:hover {
  background: #F3F4F6;
}

.dl-dd__menu {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 10;
  min-width: 190px;
  margin: 0;
  padding: 6px;
  list-style: none;
  border: 1px solid #E5E7EB;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 12px 28px rgba(17, 24, 39, 0.12);
}

.dl-dd__menu[hidden] {
  display: none;
}

.dl-dd__menu button {
  width: 100%;
  padding: 9px 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font-size: 14px;
  cursor: pointer;
}

.dl-dd__menu button:hover,
.dl-dd__menu button:focus-visible {
  background: #FFF1F2;
  color: #BE123C;
  outline: none;
}

.dl-dd__menu .is-danger {
  color: #BE123C;
}`,
    javascript: `const root = document.querySelector('.dl-dd');
const trigger = root.querySelector('.dl-dd__trigger');
const menu = root.querySelector('.dl-dd__menu');

function setOpen(open) {
  menu.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (open) menu.querySelector('button').focus();
}

trigger.addEventListener('click', () => {
  setOpen(menu.hidden);
});

menu.addEventListener('click', (event) => {
  const item = event.target.closest('button');
  if (!item) return;
  trigger.firstChild.textContent = item.textContent + ' ';
  setOpen(false);
  trigger.focus();
});

document.addEventListener('click', (event) => {
  if (!root.contains(event.target)) setOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !menu.hidden) {
    setOpen(false);
    trigger.focus();
  }
});`,
    react: `import { useEffect, useRef, useState } from 'react';
import './DropdownMenu.css';

export default function DropdownMenu({ label = 'Options', items, onSelect }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => {
      if (!rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current.focus();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="dl-dd" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="dl-dd__trigger"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {label} <span aria-hidden="true">&#9662;</span>
      </button>
      {open && (
        <ul className="dl-dd__menu" role="menu">
          {items.map((item) => (
            <li key={item} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelect?.(item);
                  setOpen(false);
                  triggerRef.current.focus();
                }}
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Usage:
// <DropdownMenu items={['Edit', 'Duplicate', 'Archive', 'Delete']} onSelect={console.log} />`,
  },
};
