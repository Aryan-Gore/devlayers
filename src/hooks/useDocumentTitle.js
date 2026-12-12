import { useEffect } from 'react';

const BASE = 'DevLayers';

/** Sets document.title for the current page. Pass nothing for the default title. */
export default function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${BASE}` : `${BASE} — Build faster. Code smarter.`;
  }, [title]);
}
