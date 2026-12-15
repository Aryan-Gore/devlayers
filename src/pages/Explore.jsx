import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Seo from '../components/common/Seo';
import Icon from '../components/common/Icon';
import StateMessage from '../components/common/StateMessage';
import SearchBar from '../components/search/SearchBar';
import FilterPanel from '../components/filters/FilterPanel';
import ActiveFilters from '../components/filters/ActiveFilters';
import SortSelect from '../components/filters/SortSelect';
import ComponentGrid, { ComponentGridSkeleton } from '../components/cards/ComponentGrid';
import Pagination from '../components/pagination/Pagination';
import useExploreParams from '../hooks/useExploreParams';
import useComponents from '../hooks/useComponents';
import useAsync from '../hooks/useAsync';
import useDebounce from '../hooks/useDebounce';
import { useFavoriteIds } from '../hooks/useFavorites';
import { useLocalVersion } from '../hooks/useLocalComponents';
import { getFacets } from '../services/componentService';
import { cleanSearchInput } from '../utils/componentFilters';
import { countActiveFilters } from '../utils/queryParams';
import { pluralize } from '../utils/formatters';
import './Explore.css';

const SEARCH_DEBOUNCE_MS = 300;

export default function Explore() {
  const { state, update, reset } = useExploreParams();
  const location = useLocation();
  const favoriteIds = useFavoriteIds();
  const localVersion = useLocalVersion();
  const facets = useAsync(getFacets, [localVersion]);

  // ---- Search box: local text, debounced into the URL -----------------------
  // `lastPushed` is the last search value this page wrote to (or read from) the
  // URL. It stops the URL -> input and input -> URL syncs from feeding each other.
  const [searchText, setSearchText] = useState(state.search);
  const debouncedSearch = useDebounce(searchText, SEARCH_DEBOUNCE_MS);
  const lastPushed = useRef(state.search);

  useEffect(() => {
    // The URL changed from outside (Back/Forward, chip removed, Clear filters).
    if (state.search !== lastPushed.current) {
      lastPushed.current = state.search;
      setSearchText(state.search);
    }
  }, [state.search]);

  useEffect(() => {
    const next = cleanSearchInput(debouncedSearch);
    if (next === lastPushed.current) return;
    lastPushed.current = next;
    update({ search: next }, { replace: true }); // typing never spams history
  }, [debouncedSearch, update]);

  const submitSearch = (value) => {
    const next = cleanSearchInput(value);
    lastPushed.current = next;
    setSearchText(next);
    update({ search: next }, { replace: true });
  };

  const clearSearch = () => {
    lastPushed.current = '';
    setSearchText('');
    update({ search: '' }, { replace: true });
  };

  // ---- Data ------------------------------------------------------------------
  const query = useMemo(
    () => ({
      page: state.page,
      limit: state.pageSize,
      search: state.search,
      category: state.category,
      framework: state.frameworks,
      tags: state.tags,
      sort: state.sort,
      ids: state.saved ? favoriteIds : undefined,
    }),
    [state, favoriteIds],
  );
  const { components, pagination, isCurrent, status, isInitialLoading, retry } = useComponents(query);

  // An out-of-range page (e.g. ?page=99, or filters that now match less) is
  // corrected to the nearest valid page, replacing the history entry.
  useEffect(() => {
    if (isCurrent && pagination && pagination.currentPage !== state.page) {
      update({ page: pagination.currentPage }, { replace: true });
    }
  }, [isCurrent, pagination, state.page, update]);

  // ---- Scroll + focus the results when the PAGE changes ----------------------
  const resultsRef = useRef(null);
  const previousPage = useRef(state.page);
  useEffect(() => {
    if (previousPage.current === state.page) return;
    previousPage.current = state.page;
    const heading = resultsRef.current;
    if (!heading) return;
    heading.scrollIntoView({ block: 'start' });
    heading.focus({ preventScroll: true });
  }, [state.page]);

  // ---- UI state -----------------------------------------------------------------
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = countActiveFilters(state);
  const linkState = useMemo(() => ({ from: `${location.pathname}${location.search}` }), [location.pathname, location.search]);
  const onChange = useCallback((patch) => update(patch), [update]);
  const clearAll = useCallback(() => {
    lastPushed.current = '';
    setSearchText('');
    reset({ sort: state.sort, pageSize: state.pageSize });
  }, [reset, state.sort, state.pageSize]);

  const total = pagination?.totalItems ?? 0;
  const hasResults = components && components.length > 0;
  const showEmpty = isCurrent && total === 0;
  const noFavorites = state.saved && favoriteIds.length === 0;
  const countText = pagination ? pluralize(total, 'component') : 'Loading components…';

  return (
    <div className="explore">
      <Seo
        title="Explore components"
        description="Search and filter reusable UI components by category, framework and tag, then preview them live and copy the code."
        path="/explore"
      />

      <header className="explore__header">
        <div className="container">
          <h1 className="explore__title">Explore components</h1>
          <p className="explore__lead">Search the library, narrow it down with filters and copy the code you need.</p>
          <div className="explore__search">
            <SearchBar
              value={searchText}
              onChange={setSearchText}
              onSubmit={submitSearch}
              onClear={clearSearch}
              placeholder="Search by name, tag, category or framework…"
              shortcut
            />
          </div>
        </div>
      </header>

      <div className="container explore__layout">
        <aside className={'explore__filters' + (filtersOpen ? ' is-open' : '')} aria-label="Filters">
          {!facets.data ? <div className="skeleton explore__filters-skel" aria-hidden="true" /> : <FilterPanel
            facets={facets.data}
            state={state}
            onChange={onChange}
            onClear={clearAll}
            activeCount={activeCount}
            savedCount={favoriteIds.length}
          />}
        </aside>

        <section className="explore__results" aria-labelledby="results-heading">
          <div className="explore__toolbar">
            <h2 id="results-heading" ref={resultsRef} tabIndex={-1} className="explore__count">{countText}</h2>
            <button
              type="button"
              className="btn btn--secondary btn--sm explore__filter-toggle"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Icon name="sliders" size={16} />
              Filters{activeCount > 0 ? ` (${activeCount})` : ''}
            </button>
            <SortSelect value={state.sort} onChange={(sort) => onChange({ sort })} />
          </div>

          <p className="sr-only" role="status" aria-live="polite">{isCurrent ? countText : ''}</p>

          <ActiveFilters state={state} onChange={onChange} onClear={clearAll} />

          {status === 'error' ? (
            <StateMessage
              icon="alert"
              tone="error"
              title="We couldn’t load components"
              description="Something went wrong while loading the catalog. Check your connection and try again."
              actions={[{ label: 'Try again', onClick: retry, variant: 'primary', icon: 'refresh' }]}
            />
          ) : isInitialLoading ? (
            <ComponentGridSkeleton count={Math.min(state.pageSize, 6)} />
          ) : showEmpty ? (
            noFavorites ? (
              <StateMessage
                icon="heart"
                title="No saved components yet"
                description="Tap the heart on any component to save it here. Favorites are stored in this browser only."
                actions={[{ label: 'Browse all components', onClick: () => update({ saved: false }), variant: 'primary', icon: 'search' }]}
              />
            ) : (
              <StateMessage
                icon="searchX"
                title="No components match your filters"
                description="Try a different search term, or remove some filters to see more results."
                actions={[{ label: 'Clear filters', onClick: clearAll, variant: 'primary', icon: 'refresh' }]}
              />
            )
          ) : hasResults ? (
            <>
              <ComponentGrid components={components} busy={!isCurrent} linkState={linkState} label="Components" />
              <Pagination
                pagination={pagination}
                onPageChange={(page) => update({ page })}
                onPageSizeChange={(pageSize) => update({ pageSize })}
              />
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
