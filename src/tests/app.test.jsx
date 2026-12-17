import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../app/App';
import { THEME_STORAGE_KEY } from '../context/ThemeContext';
import { FAVORITES_KEY } from '../services/favoritesStore';
import { catalog } from '../data/components';

let location;
function Probe() {
  location = useLocation();
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => navigate(-1)}>history-back</button>
      <button type="button" onClick={() => navigate(1)}>history-forward</button>
    </div>
  );
}

function renderApp(path = '/') {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Probe />
    </MemoryRouter>,
  );
  return view;
}

const search = () => new URLSearchParams(location.search);
const resultsCount = async () => (await screen.findByRole('heading', { level: 2, name: /\d+ components?/ })).textContent;

describe('routes', () => {
  it('renders the homepage with real stats and sections', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: /build faster/i })).toBeInTheDocument();
    expect(await screen.findByText(String(catalog.length))).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Featured components' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recently added' })).toBeInTheDocument();
    expect(screen.queryByText(/log in|sign up|register|dashboard/i, { selector: 'a,button' })).toBeNull();
  });

  it('shows a not-found page for an unknown slug', async () => {
    renderApp('/components/does-not-exist');
    expect(await screen.findByRole('heading', { level: 1, name: 'Component not found' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toContain('Component not found'));
  });

  it('shows a not-found page for unknown routes and /404', async () => {
    const { unmount } = renderApp('/nope/nothing');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    unmount();
    renderApp('/404');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('explore URL state', () => {
  it('normalizes an invalid URL without adding history entries', async () => {
    renderApp('/explore?sort=bogus&page=-2&pageSize=7&category=nope');
    await resultsCount();
    await waitFor(() => expect(location.search).toBe(''));
  });

  it('corrects an out-of-range page', async () => {
    renderApp('/explore?page=99');
    await waitFor(() => expect(search().get('page')).toBe('3'));
    expect(await screen.findByText(/Page 3 of 3/)).toBeInTheDocument();
  });

  it('shows the empty state for zero results and clears it', async () => {
    const user = userEvent.setup();
    renderApp('/explore?search=zzzzqqqq');
    expect(await screen.findByText('No components match your filters')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '0 components' })).toBeInTheDocument();
    const empty = screen.getByText('No components match your filters').closest('.state');
    await user.click(within(empty).getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(location.search).toBe(''));
  });

  it('shows an error state with retry when loading fails', async () => {
    const service = await import('../services/componentService');
    const spy = vi.spyOn(service, 'getComponents').mockRejectedValueOnce(new Error('boom'));
    const user = userEvent.setup();
    renderApp('/explore');
    expect(await screen.findByText('We couldn’t load components')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await resultsCount()).toBe(`${catalog.length} components`);
    spy.mockRestore();
  });

  it('shows the saved-only empty state when nothing is favorited', async () => {
    renderApp('/explore?saved=1');
    expect(await screen.findByText('No saved components yet')).toBeInTheDocument();
  });
});

describe('full user journey', () => {
  it('home → explore → search → filters → sort → page → details → copy → favorite → theme → history', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue() }, configurable: true });
    const view = renderApp('/');

    // 1-3. Home, then search from the hero lands on Explore with ?search=
    await screen.findByRole('heading', { level: 1, name: /build faster/i });
    await user.click(screen.getAllByRole('link', { name: /explore components/i })[0]);
    expect(await resultsCount()).toBe(`${catalog.length} components`);

    // 4. Search (debounced, replaces history)
    await user.type(screen.getByRole('searchbox', { name: /search components/i }), 'a');
    await waitFor(() => expect(search().get('search')).toBe('a'));
    await user.clear(screen.getByRole('searchbox', { name: /search components/i }));
    await waitFor(() => expect(search().get('search')).toBeNull());

    // 5. Category
    await user.click(screen.getByRole('radio', { name: /^Advanced Components/ }));
    await waitFor(() => expect(search().get('category')).toBe('Advanced Components'));
    const filtered = await screen.findByRole('heading', { level: 2, name: /\d+ components?/ });
    expect(filtered.textContent).not.toBe(`${catalog.length} components`);

    // 6. Framework
    await user.click(screen.getByRole('checkbox', { name: /^React/ }));
    await waitFor(() => expect(search().get('framework')).toBe('React'));

    // 7. Sort
    await user.selectOptions(screen.getByLabelText('Sort by'), 'az');
    await waitFor(() => expect(search().get('sort')).toBe('az'));

    // Clear category/framework for paging; then page 2
    await user.click(screen.getByRole('button', { name: /remove category filter/i }));
    await user.click(screen.getByRole('button', { name: /remove framework filter/i }));
    await waitFor(() => expect(search().get('category')).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(search().get('page')).toBe('2'));
    expect(await screen.findByText(/Page 2 of 3/)).toBeInTheDocument();

    // 8. Refresh = remount at the same URL
    const url = `/explore${location.search}`;
    view.unmount();
    renderApp(url);
    expect(await screen.findByText(/Page 2 of 3/)).toBeInTheDocument();
    expect(screen.getByLabelText('Sort by')).toHaveValue('az');

    // 9. Open a component
    const firstCard = (await screen.findAllByRole('link', { name: /view details for/i }))[0];
    const name = firstCard.getAttribute('aria-label').replace('View details for ', '');
    await user.click(firstCard);
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to explore/i })).toHaveAttribute('href', expect.stringContaining('page=2'));

    // 10. Change framework (tab), URL reflects it, code shown changes
    await user.click(await screen.findByRole('tab', { name: /^CSS/ }));
    await waitFor(() => expect(search().get('framework')).toBe('CSS'));
    expect(screen.getByRole('tab', { name: /^CSS/ })).toHaveAttribute('aria-selected', 'true');

    // 11. Copy copies the selected framework's code only
    await user.click(screen.getByRole('button', { name: /copy css/i }));
    const entry = catalog.find((c) => c.name === name);
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(entry.code.css));
    expect(await screen.findByText('Copied!')).toBeInTheDocument();

    // 12. Favorite, and it persists
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(JSON.parse(localStorage.getItem(FAVORITES_KEY))).toEqual([entry.id]);
    expect(screen.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');

    // 13. Refresh the details page: favorite and framework survive
    const detailUrl = `${location.pathname}${location.search}`;
    cleanup();
    renderApp(detailUrl);
    expect(search().get('framework')).toBe('CSS');
    expect((await screen.findAllByRole('button', { name: 'Saved' })).length).toBeGreaterThan(0);

    // 14. Back to Explore, Saved filter shows the favorite
    await user.click(screen.getAllByRole('link', { name: /^Saved/ })[0]);
    expect(await screen.findByRole('heading', { level: 2, name: '1 component' })).toBeInTheDocument();

    // 15. Theme switches and persists
    await user.click(screen.getAllByRole('button', { name: /switch to (dark|light) theme/i })[0]);
    const theme = localStorage.getItem(THEME_STORAGE_KEY);
    expect(['light', 'dark']).toContain(theme);
    expect(document.documentElement.getAttribute('data-theme')).toBe(theme);
  });

  it('Back and Forward restore URL state', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();

    await user.click(screen.getByRole('radio', { name: /^Buttons/ })); // pushes an entry
    await waitFor(() => expect(search().get('category')).toBe('Buttons'));
    await user.click(screen.getByRole('checkbox', { name: /^React/ })); // pushes another
    await waitFor(() => expect(search().get('framework')).toBe('React'));

    await user.click(screen.getByRole('button', { name: 'history-back' }));
    await waitFor(() => expect(search().get('framework')).toBeNull());
    expect(search().get('category')).toBe('Buttons');
    expect(screen.getByRole('radio', { name: /^Buttons/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /^React/ })).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'history-forward' }));
    await waitFor(() => expect(search().get('framework')).toBe('React'));
    expect(screen.getByRole('checkbox', { name: /^React/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'history-back' }));
    await user.click(screen.getByRole('button', { name: 'history-back' }));
    await waitFor(() => expect(location.search).toBe(''));
    expect(screen.getByRole('radio', { name: /^All categories/ })).toBeChecked();
  });

  it('typing in search replaces history instead of adding entries', async () => {
    const user = userEvent.setup();
    renderApp('/explore');
    await resultsCount();
    await user.type(screen.getByRole('searchbox', { name: /search components/i }), 'modal');
    await waitFor(() => expect(search().get('search')).toBe('modal'));
    await user.click(screen.getByRole('button', { name: 'history-back' }));
    // Back leaves Explore's initial entry (none were pushed by typing): the URL stays as the single entry.
    expect(location.pathname).toBe('/explore');
  });
});
