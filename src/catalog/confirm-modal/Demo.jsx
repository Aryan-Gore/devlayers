import { useState } from 'react';
import ConfirmModal from './Component.jsx';

/** Preview harness: wires ConfirmModal to local state so the live preview is interactive. */
export default function Demo() {
  const [open, setOpen] = useState(false);
  const [deleted, setDeleted] = useState(false);

  return (
    <>
      <button type="button" className="dl-open" onClick={() => setOpen(true)}>
        {deleted ? 'Deleted ✓' : 'Delete project'}
      </button>
      <ConfirmModal
        open={open}
        title="Delete this project?"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setDeleted(true);
          setOpen(false);
        }}
      >
        This action cannot be undone. All files and history will be removed.
      </ConfirmModal>
    </>
  );
}
