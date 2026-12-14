import { useEffect, useRef, useState } from 'react';
import './DropdownMenu.css';

export default function DropdownMenu({ label = 'Options', items = ['Edit', 'Duplicate', 'Archive', 'Delete'], onSelect }) {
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
// <DropdownMenu items={['Edit', 'Duplicate', 'Archive', 'Delete']} onSelect={console.log} />
