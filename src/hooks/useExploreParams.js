import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { buildExploreSearchParams, parseExploreParams } from '../utils/queryParams';

/**
 * Explore state lives in the URL, so refresh, Back/Forward and shared links
 * all just work. This hook:
 *  - parses the URL into normalized state,
 *  - rewrites a malformed URL to its canonical form (replace, so no extra history entry),
 *  - exposes update(patch) which resets to page 1 whenever anything but the page changes.
 *
 * update(patch, { replace }) pushes a history entry by default; pass
 * replace: true for high-frequency changes such as typing in search.
 */
export default function useExploreParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.toString();

  const state = useMemo(() => parseExploreParams(searchParams), [raw]); // eslint-disable-line react-hooks/exhaustive-deps

  // Normalize invalid / non-canonical URLs once.
  useEffect(() => {
    const canonical = buildExploreSearchParams(state).toString();
    if (canonical !== raw) setSearchParams(canonical, { replace: true });
  }, [state, raw, setSearchParams]);

  const update = useCallback(
    (patch, { replace = false } = {}) => {
      setSearchParams(
        (previous) => {
          const next = { ...parseExploreParams(previous), ...patch };
          if (!('page' in patch)) next.page = 1;
          return buildExploreSearchParams(next);
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  const reset = useCallback(
    (keep = {}) => setSearchParams(buildExploreSearchParams(keep)),
    [setSearchParams],
  );

  return { state, update, reset };
}
