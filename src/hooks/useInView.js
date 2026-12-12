import { useEffect, useState } from 'react';

/**
 * Returns true once the referenced element has entered the viewport.
 * Used to lazy-mount sandboxed preview iframes so a page with many
 * component cards doesn't spin up every iframe at once.
 */
export default function useInView(ref, { rootMargin = '200px' } = {}) {
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return undefined;

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, inView, rootMargin]);

  return inView;
}
