import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Runs an async function whenever `deps` change and tracks its status.
 *
 *  - status: 'loading' | 'success' | 'error'
 *  - the PREVIOUS data is kept while a new request is in flight, so lists
 *    don't collapse (no layout shift) when filters change.
 *  - responses from superseded requests are ignored (no race conditions).
 *  - retry() re-runs the request after an error.
 */
export default function useAsync(asyncFn, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const fnRef = useRef(asyncFn);
  fnRef.current = asyncFn;

  useEffect(() => {
    let cancelled = false;
    setState((previous) => (previous.status === 'loading' ? previous : { ...previous, status: 'loading', error: null }));

    Promise.resolve()
      .then(() => fnRef.current())
      .then(
        (data) => {
          if (!cancelled) setState({ status: 'success', data, error: null });
        },
        (error) => {
          if (!cancelled) setState({ status: 'error', data: null, error });
        },
      );

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    ...state,
    isLoading: state.status === 'loading',
    /** True only until the very first result arrives. */
    isInitialLoading: state.status === 'loading' && state.data === null,
    retry,
  };
}
