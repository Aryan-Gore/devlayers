import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import './DeleteConfirmation.css';

/**
 * Confirmation before a destructive action, as an accessible alert dialog:
 * focus moves to the SAFE button (Cancel), Tab stays inside, Escape cancels,
 * and focus returns to the control that opened it.
 */
export default function DeleteConfirmation({ component, onConfirm, onCancel }) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef(null);
  const dialogRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    cancelRef.current?.focus();
    return () => opener instanceof HTMLElement && opener.isConnected && opener.focus();
  }, []);

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = dialogRef.current.querySelectorAll('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div className="confirm" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div ref={dialogRef} className="confirm__dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId} onKeyDown={onKeyDown}>
        <h2 id={titleId} className="confirm__title">Delete “{component.name}”?</h2>
        <p id={descId} className="confirm__text">
          This permanently removes the component from this browser. Built-in components are not affected.
          Export it first if you may want it back.
        </p>
        <div className="confirm__actions">
          <button ref={cancelRef} type="button" className="btn btn--secondary" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--danger" onClick={() => onConfirm(component)}>Delete component</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
