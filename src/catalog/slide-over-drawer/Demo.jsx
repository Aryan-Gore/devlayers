import { useState } from 'react';
import SlideOverDrawer from './Component.jsx';

/** Preview harness: owns the open state and renders sample filter fields. */
export default function Demo() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="dl-dr-open" onClick={() => setOpen(true)}>Open filters</button>
      <SlideOverDrawer open={open} onClose={() => setOpen(false)}>
        <label><input type="checkbox" defaultChecked /> In stock</label>
        <label><input type="checkbox" /> On sale</label>
        <label><input type="checkbox" /> Free shipping</label>
      </SlideOverDrawer>
    </>
  );
}
