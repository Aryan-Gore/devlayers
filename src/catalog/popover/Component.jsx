import { useEffect, useId, useRef, useState } from 'react';
import './Popover.css';

export default function Popover({ label = 'What is a workspace?', title = 'Workspaces', children }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;

    const onClick = (event) => {
      if (!rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current.focus();
      }
    };

    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="dl-pop" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="dl-pop__trigger"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      <div className="dl-pop__panel" id={panelId} role="region" aria-label={title + ' help'} hidden={!open}>
        <h4>{title}</h4>
        <p>{children ?? 'A workspace groups your projects, members and billing in one place.'}</p>
        <a href="#">Learn more</a>
      </div>
    </div>
  );
}
