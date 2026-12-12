export default {
  id: 'confirm-modal',
  name: 'Confirm Modal',
  description: 'An accessible confirmation dialog with overlay, Escape to close and focus handling.',
  category: 'Modals',
  frameworks: ['HTML', 'React'],
  tags: ['modal', 'dialog', 'confirm', 'overlay'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-10-21',
  featured: false,
  stats: { likes: 1105, copies: 4380 },
  dependencies: ['react'],
  docs: 'Uses role="dialog" and aria-modal. Focus moves into the dialog on open and returns to the trigger on close. Click the overlay or press Escape to dismiss.',
  code: {
    html: `<button class="dl-open" type="button">Delete project</button>

<div class="dl-overlay" hidden>
  <div class="dl-modal" role="dialog" aria-modal="true" aria-labelledby="dl-modal-title">
    <h3 id="dl-modal-title">Delete this project?</h3>
    <p>This action cannot be undone. All files and history will be removed.</p>
    <div class="dl-modal__actions">
      <button class="dl-cancel" type="button">Cancel</button>
      <button class="dl-confirm" type="button">Delete</button>
    </div>
  </div>
</div>`,
    css: `.dl-open,
.dl-cancel,
.dl-confirm {
  padding: 10px 18px;
  border-radius: 10px;
  font-weight: 600;
  cursor: pointer;
  transition: background 160ms ease;
}

.dl-open {
  border: 1px solid #D1D5DB;
  background: #fff;
}

.dl-open:hover {
  background: #F3F4F6;
}

.dl-overlay {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(17, 24, 39, 0.55);
  animation: dl-fade 160ms ease;
}

.dl-overlay[hidden] {
  display: none;
}

.dl-modal {
  width: 100%;
  max-width: 400px;
  padding: 28px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.25);
  animation: dl-pop 200ms ease;
}

.dl-modal h3 {
  margin: 0 0 8px;
  font-size: 20px;
}

.dl-modal p {
  margin: 0 0 24px;
  color: #4B5563;
  font-size: 14px;
}

.dl-modal__actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.dl-cancel {
  border: 1px solid #D1D5DB;
  background: #fff;
}

.dl-confirm {
  border: 0;
  background: #E11D48;
  color: #fff;
}

.dl-confirm:hover {
  background: #BE123C;
}

@keyframes dl-fade {
  from { opacity: 0; }
}

@keyframes dl-pop {
  from { opacity: 0; transform: translateY(8px) scale(0.98); }
}`,
    javascript: `const openButton = document.querySelector('.dl-open');
const overlay = document.querySelector('.dl-overlay');
const cancel = document.querySelector('.dl-cancel');
const confirmButton = document.querySelector('.dl-confirm');

function openModal() {
  overlay.hidden = false;
  cancel.focus();
}

function closeModal() {
  overlay.hidden = true;
  openButton.focus();
}

openButton.addEventListener('click', openModal);
cancel.addEventListener('click', closeModal);

confirmButton.addEventListener('click', () => {
  closeModal();
  openButton.textContent = 'Deleted ✓';
});

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !overlay.hidden) closeModal();
});`,
    react: `import { useEffect, useRef } from 'react';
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
// </ConfirmModal>`,
  },
};
