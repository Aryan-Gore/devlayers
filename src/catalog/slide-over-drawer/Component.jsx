import { useEffect, useRef } from 'react';
import './SlideOverDrawer.css';

export default function SlideOverDrawer({ open, onClose, title = 'Filters', children }) {
  const drawerRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      // Keep Tab focus inside the drawer while it is open.
      const items = Array.from(drawerRef.current.querySelectorAll('button, input, [href]')).filter((el) => !el.disabled);
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="dl-dr-overlay" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <aside ref={drawerRef} className="dl-dr" role="dialog" aria-modal="true" aria-labelledby="dl-dr-title">
        <header className="dl-dr__head">
          <h3 id="dl-dr-title">{title}</h3>
          <button ref={closeRef} type="button" className="dl-dr__close" aria-label={'Close ' + title.toLowerCase()} onClick={onClose}>
            &times;
          </button>
        </header>
        <div className="dl-dr__body">{children}</div>
        <footer className="dl-dr__foot">
          <button type="button" className="dl-dr__apply" onClick={onClose}>Apply filters</button>
        </footer>
      </aside>
    </div>
  );
}

// Usage:
// const [open, setOpen] = useState(false);
// <button onClick={() => setOpen(true)}>Open filters</button>
// <SlideOverDrawer open={open} onClose={() => setOpen(false)}>...</SlideOverDrawer>
