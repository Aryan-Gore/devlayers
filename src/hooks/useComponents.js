import { getComponents } from '../services/componentService';
import useAsync from './useAsync';
import { useLocalVersion } from './useLocalComponents';

/**
 * Loads one page of components for the given query. The hook does not care
 * whether the data comes from the local catalog or a REST API.
 *
 * While a new query is loading, `components` / `pagination` still hold the
 * PREVIOUS result (so the list doesn't collapse). `isCurrent` is true only when
 * that data answers the CURRENT query: use it before acting on the response
 * (e.g. clamping an out-of-range page).
 *
 * @param {object} query same shape as componentService.getComponents params
 */
export default function useComponents(query) {
  const localVersion = useLocalVersion(); // refetch when Studio components change
  const key = JSON.stringify([query, localVersion]);
  const { data, ...rest } = useAsync(async () => ({ key, result: await getComponents(query) }), [key]);

  return {
    components: data?.result.data ?? null,
    pagination: data?.result.pagination ?? null,
    isCurrent: data?.key === key && rest.status === 'success',
    ...rest,
  };
}
