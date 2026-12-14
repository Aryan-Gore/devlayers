import { useEffect, useRef } from 'react';
import './ConfirmModal.css';

export default function ConfirmModal({ open, title, children, confirmLabel = 'Delete', onConfirm, onCancel }) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="dl-overlay" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="dl-modal" role="dialog" aria-modal="true" aria-labelledby="dl-modal-title">
        <h3 id="dl-modal-title">{title}</h3>
        <p>{children}</p>
        <div className="dl-modal__actions">
          <button ref={cancelRef} type="button" className="dl-cancel" onClick={onCancel}>Cancel</button>
          <button type="button" className="dl-confirm" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// Usage:
// const [open, setOpen] = useState(false);
// <ConfirmModal open={open} title="Delete this project?" onCancel={() => setOpen(false)} onConfirm={remove}>
//   This action cannot be undone.
// </ConfirmModal>
