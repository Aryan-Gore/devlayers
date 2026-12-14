import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import AppProviders from '../app/providers/AppProviders';
import ThemeToggle from '../components/common/ThemeToggle';
import CodeViewer from '../components/code/CodeViewer';
import Pagination from '../components/pagination/Pagination';
import App from '../app/App';
import { THEME_STORAGE_KEY } from '../context/ThemeContext';
import { catalog } from '../data/components';
import { buildPagination } from '../utils/pagination';
import { loadReactPreview } from '../components/preview/reactDemos';

const wrap = (ui) => render(<MemoryRouter><AppProviders>{ui}</AppProviders></MemoryRouter>);

describe('theme', () => {
  it('toggles, applies data-theme and persists', async () => {
    const user = userEvent.setup();
    wrap(<ThemeToggle />);
    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
  it('restores the stored theme and ignores garbage', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    wrap(<ThemeToggle />);
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
  it('falls back to the system preference when storage is invalid', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple');
    const original = window.matchMedia;
    window.matchMedia = (q) => ({ matches: q.includes('dark'), media: q, addEventListener() {}, removeEventListener() {} });
    wrap(<ThemeToggle />);
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    window.matchMedia = original;
  });
  it('still switches when localStorage throws', async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    wrap(<ThemeToggle />);
    await user.click(screen.getByRole('button', { name: /switch to dark theme/i }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    spy.mockRestore();
  });
});

describe('code viewer', () => {
  const entry = catalog.find((c) => c.slug === 'accordion');

  it('copies only the selected framework and reports failure with a toast', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = vi.fn().mockReturnValue(false);
    wrap(<CodeViewer component={entry} framework="JavaScript" panelId="p" labelledBy="t" />);
    expect(screen.getByText('script.js')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /copy javascript/i }));
    expect(await screen.findByText(/couldn’t copy automatically/i)).toBeInTheDocument();
  });

  it('disables copy and explains when a framework has no code', () => {
    const empty = { ...entry, code: { ...entry.code, javascript: '' } };
    wrap(<CodeViewer component={empty} framework="JavaScript" panelId="p" labelledBy="t" />);
    expect(screen.getByText(/no javascript code is available/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy javascript/i })).toBeDisabled();
  });
});

describe('pagination component', () => {
  it('disables first/previous on page 1 and next/last on the final page', () => {
    const { rerender } = render(<Pagination pagination={buildPagination({ page: 1, pageSize: 12, totalItems: 31 })} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    rerender(<Pagination pagination={buildPagination({ page: 3, pageSize: 12, totalItems: 31 })} onPageChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Last page' })).toBeDisabled();
    expect(screen.getByText(/Page 3 of 3/)).toBeInTheDocument();
  });
  it('renders nothing with zero results', () => {
    const { container } = render(<Pagination pagination={buildPagination({ page: 1, pageSize: 12, totalItems: 0 })} onPageChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
  it('reports page changes', async () => {
    const onPageChange = vi.fn();
    render(<Pagination pagination={buildPagination({ page: 2, pageSize: 12, totalItems: 31 })} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});

describe('details page framework handling', () => {
  it('falls back to the first framework for an unavailable ?framework= (bento-grid has no JavaScript)', async () => {
    render(<MemoryRouter initialEntries={['/components/bento-grid?framework=JavaScript']}><App /></MemoryRouter>);
    expect(await screen.findByRole('heading', { level: 1, name: 'Bento Grid' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^JavaScript/ })).toBeNull();
    expect(screen.getByRole('tab', { name: /^HTML/ })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('React previews', () => {
  it('every catalog component has a loadable, renderable React preview', async () => {
    for (const entry of catalog) {
      const Demo = await loadReactPreview(entry.slug);
      expect(typeof Demo, entry.slug).toBe('function');
      const { unmount, container } = render(<Demo />);
      expect(container.firstChild, entry.slug).not.toBeNull();
      unmount();
    }
  });
  it('rejects for unknown slugs', async () => {
    await expect(loadReactPreview('nope')).rejects.toThrow();
  });
});
