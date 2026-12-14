import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Route-change scroll + focus management for a client-rendered app.
 *
 *  - Scrolls to the top when the PATH changes (not when only the query string
 *    changes, so filtering on Explore doesn't jump the page).
 *  - Honors #hash links (e.g. /#categories).
 *  - Moves focus to <main> after navigating, so keyboard and screen-reader
 *    users start at the new page's content. Skipped on the initial load.
 */
export default function ScrollManager({ mainRef }) {
  const { pathname, hash } = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const frame = requestAnimationFrame(() => {
        const target = document.getElementById(id);
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
      });
      first.current = false;
      return () => cancelAnimationFrame(frame);
    }

    window.scrollTo(0, 0);
    if (!first.current) mainRef.current?.focus({ preventScroll: true });
    first.current = false;
    return undefined;
  }, [pathname, hash, mainRef]);

  return null;
}
