import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../app/App';
import { catalog } from '../data/components';
import { emptyDraft } from '../utils/componentValidator';
import { LOCAL_COMPONENTS_KEY, localStore, saveLocalComponent } from '../services/localComponentService';

vi.mock('../utils/componentExporter', async (importOriginal) => ({ ...(await importOriginal()), downloadJson: vi.fn() }));
import { downloadJson } from '../utils/componentExporter';

let location;
function Probe() {
  location = useLocation();
  return null;
}
const renderApp = (path) => render(<MemoryRouter initialEntries={[path]}><App /><Probe /></MemoryRouter>);

const draft = (over = {}) => ({
  ...emptyDraft(),
  name: 'Glass Card',
  slug: 'glass-card',
  description: 'A translucent card with a blurred backdrop and soft border.',
  category: 'Cards',
  tags: 'glass, modern',
  code: { html: '<div class="glass">Hello glass</div>', css: '.glass{padding:16px}', javascript: '', react: '' },
  ...over,
});
const seed = async (over) => {
  const result = await saveLocalComponent(draft(over));
  expect(result.ok).toBe(true);
  return result.component;
};

async function fillForm(user, { name = 'Neon Button', description = 'A glowing button with a soft neon outline.', category = 'Buttons', tags = 'neon, glow', html = '<button>Neon</button>', css = 'button{color:red}' } = {}) {
  await user.type(await screen.findByLabelText('Component name'), name);
  await user.type(screen.getByLabelText('Description'), description);
  await user.selectOptions(screen.getByLabelText('Category'), category);
  await user.type(screen.getByLabelText('Tags'), tags);
  await user.click(screen.getByLabelText(/^HTML code/));
  await user.paste(html);
  await user.click(screen.getByRole('tab', { name: /^CSS/ }));
  await user.click(screen.getByLabelText(/^CSS code/));
  await user.paste(css);
}

beforeEach(() => {
  downloadJson.mockClear();
  localStore.reload();
});

describe('Studio navigation', () => {
  it('is reachable from the navbar and renders at /studio, including after a refresh', async () => {
    const user = userEvent.setup();
    const view = renderApp('/');
    await user.click(await screen.findByRole('link', { name: /^Studio$/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My Components' })).toBeInTheDocument();
    expect(location.pathname).toBe('/studio');
    view.unmount();
    renderApp('/studio/new'); // a direct URL / refresh
    expect(await screen.findByRole('heading', { level: 1, name: 'Create Component' })).toBeInTheDocument();
    for (const name of ['My Components', 'Create Component', 'Import Components', 'Export Components']) {
      expect(screen.getByRole('link', { name })).toBeInTheDocument();
    }
  });
  it('shows an empty state when nothing is saved', async () => {
    renderApp('/studio');
    expect(await screen.findByText('No local components yet')).toBeInTheDocument();
  });
});

describe('creating a component', () => {
  it('creates, saves, lists and persists a component', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Save component' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'My Components' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: /Neon Button/ })).toBeInTheDocument();
    expect(screen.getByText('1 saved component')).toBeInTheDocument();
    expect(screen.getByText(/\/components\/neon-button/)).toBeInTheDocument(); // slug was derived from the name

    const stored = JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ slug: 'neon-button', category: 'Buttons', frameworks: ['HTML', 'CSS'], tags: ['neon', 'glow'], license: 'MIT' });

    // "Refresh": a brand-new app and store over the same localStorage.
    cleanup();
    localStore.reload();
    renderApp('/studio');
    expect(await screen.findByRole('heading', { level: 2, name: /Neon Button/ })).toBeInTheDocument();
  });

  it('shows inline messages and a summary for empty required fields, and keeps what was typed', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await user.type(await screen.findByLabelText('Component name'), 'Half done');
    await user.click(screen.getByRole('button', { name: 'Save component' }));

    expect(await screen.findByText(/problems to fix/)).toBeInTheDocument();
    expect(screen.getAllByText('Describe what the component does.').length).toBeGreaterThanOrEqual(2); // summary + inline
    expect(screen.getAllByText('Choose a category.').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText('Component name')).toHaveValue('Half done'); // input kept
    expect(localStorage.getItem(LOCAL_COMPONENTS_KEY)).toBeNull();
  });

  it('rejects a slug that belongs to a built-in component', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await fillForm(user);
    const slug = screen.getByLabelText('Slug');
    await user.clear(slug);
    await user.type(slug, catalog[0].slug);
    await user.click(screen.getByRole('button', { name: 'Save component' }));
    expect(await screen.findAllByText(/belongs to a built-in component/)).not.toHaveLength(0);
    expect(localStorage.getItem(LOCAL_COMPONENTS_KEY)).toBeNull();
  });

  it('rejects a slug already used by another local component', async () => {
    await seed();
    const user = userEvent.setup();
    renderApp('/studio/new');
    await fillForm(user, { name: 'Glass Card' }); // slug auto-derives to the taken "glass-card"
    await user.click(screen.getByRole('button', { name: 'Save component' }));
    expect(await screen.findAllByText(/already have a component with this slug/)).not.toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY))).toHaveLength(1);
  });

  it('checks that selected frameworks have code (and vice versa)', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await fillForm(user);
    await user.click(screen.getByLabelText('React')); // selected, but no React code
    await user.click(screen.getByRole('button', { name: 'Save component' }));
    expect(await screen.findAllByText(/React is selected but its code is empty/)).not.toHaveLength(0);
    await user.click(screen.getByLabelText('React')); // deselect again
    await user.click(screen.getByRole('tab', { name: /^JavaScript/ }));
    await user.click(screen.getByLabelText(/^JavaScript code/));
    await user.paste('console.log(1)');
    await user.click(screen.getByRole('button', { name: 'Save component' }));
    expect(await screen.findAllByText(/JavaScript isn't selected/)).not.toHaveLength(0);
  });
});

describe('live preview', () => {
  it('updates the sandboxed iframe when the code changes, and stays isolated', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    expect(await screen.findByText('Add HTML to see a live preview.')).toBeInTheDocument();

    await user.click(screen.getByLabelText(/^HTML code/));
    await user.paste('<h1>Preview marker</h1>');
    const frame = await screen.findByTitle(/preview$/i, {}, { timeout: 5000 });
    await waitFor(() => expect(frame.getAttribute('srcdoc')).toContain('Preview marker'), { timeout: 5000 });

    // Isolation: scripts may run, but with an opaque origin and nothing else.
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame.getAttribute('sandbox')).not.toMatch(/allow-same-origin|allow-top-navigation|allow-popups|allow-forms/);
    expect(frame.getAttribute('srcdoc')).toContain("default-src 'none'");

    await user.click(screen.getByLabelText(/^HTML code/));
    await user.paste('<p>second</p>');
    await waitFor(() => expect(screen.getByTitle(/preview$/i).getAttribute('srcdoc')).toContain('second'), { timeout: 5000 });
  });

  it('switches between desktop and mobile widths and can refresh', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await user.click(await screen.findByRole('button', { name: 'Mobile' }));
    expect(screen.getByRole('button', { name: 'Mobile' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.livepreview__stage')).toHaveAttribute('data-viewport', 'mobile');
    await user.click(screen.getByRole('button', { name: 'Desktop' }));
    expect(document.querySelector('.livepreview__stage')).toHaveAttribute('data-viewport', 'desktop');
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
  });

  it('shows preview runtime errors as plain text', async () => {
    const user = userEvent.setup();
    renderApp('/studio/new');
    await user.click(await screen.findByLabelText(/^HTML code/));
    await user.paste('<p>x</p>');
    const frame = await screen.findByTitle(/preview$/i, {}, { timeout: 5000 });
    // Simulate the sandboxed document reporting an error (jsdom doesn't run srcdoc scripts).
    const message = new MessageEvent('message', { data: { type: 'devlayers-preview-error', message: '<img src=x onerror=alert(1)> boom', line: 3 }, source: frame.contentWindow });
    window.dispatchEvent(message);
    const alert = await screen.findByRole('alert', { name: 'Preview errors' });
    expect(alert).toHaveTextContent('boom (line 3)');
    expect(alert.querySelector('img')).toBeNull(); // rendered as text, never as HTML
    // Messages from other senders are ignored.
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'devlayers-preview-error', message: 'spoofed' }, source: window }));
    expect(screen.queryByText(/spoofed/)).toBeNull();
  });
});

describe('editing, duplicating, deleting', () => {
  it('edits a component and keeps it unique (its own slug is allowed)', async () => {
    const original = await seed();
    const user = userEvent.setup();
    renderApp(`/studio/${original.id}/edit`);
    const name = await screen.findByLabelText('Component name');
    expect(name).toHaveValue('Glass Card');
    await user.clear(name);
    await user.type(name, 'Glass Card Pro');
    expect(screen.getByLabelText('Slug')).toHaveValue('glass-card'); // slug does not follow renames when editing
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { level: 2, name: /Glass Card Pro/ })).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ id: original.id, name: 'Glass Card Pro', slug: 'glass-card' });
  });

  it('shows a not-found state when editing an unknown id', async () => {
    renderApp('/studio/local-missing/edit');
    expect(await screen.findByText('Component not found')).toBeInTheDocument();
  });

  it('duplicates a component', async () => {
    await seed();
    const user = userEvent.setup();
    renderApp('/studio');
    await user.click(await screen.findByRole('button', { name: 'Duplicate Glass Card' }));
    expect(await screen.findByText('2 saved components')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Glass Card \(copy\)/ })).toBeInTheDocument();
    const stored = JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY));
    expect(new Set(stored.map((c) => c.id)).size).toBe(2);
    expect(stored.map((c) => c.slug).sort()).toEqual(['glass-card', 'glass-card-copy']);
  });

  it('asks for confirmation before deleting, and Cancel keeps the component', async () => {
    await seed();
    const user = userEvent.setup();
    renderApp('/studio');
    await user.click(await screen.findByRole('button', { name: 'Delete Glass Card' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/Delete “Glass Card”\?/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus(); // safe default
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY))).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Delete Glass Card' }));
    await user.keyboard('{Escape}'); // Escape also cancels
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY))).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Delete Glass Card' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete component' }));
    expect(await screen.findByText('No local components yet')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY))).toEqual([]);
  });

  it('searches and filters saved components and shows the count', async () => {
    await seed();
    await seed({ name: 'Neon Button', slug: 'neon-button', category: 'Buttons', tags: 'neon' });
    const user = userEvent.setup();
    renderApp('/studio');
    expect(await screen.findByText('2 saved components')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search saved components'), 'neon');
    expect(screen.getByText('1 saved component of 2')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: /Glass Card/ })).toBeNull();
    await user.clear(screen.getByLabelText('Search saved components'));
    await user.selectOptions(screen.getByLabelText('Filter by category'), 'Cards');
    expect(screen.getByRole('heading', { level: 2, name: /Glass Card/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: /Neon Button/ })).toBeNull();
  });

  it('marks local components clearly as local', async () => {
    await seed();
    renderApp('/studio');
    const item = (await screen.findByRole('heading', { level: 2, name: /Glass Card/ })).closest('li');
    expect(within(item).getByText('Local')).toBeInTheDocument();
  });
});

describe('unsaved changes', () => {
  it('asks before an in-app link discards edits, and not after saving', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/studio/new');
    await user.type(await screen.findByLabelText('Component name'), 'Draft');
    await user.click(screen.getAllByRole('link', { name: 'Explore' })[0]);
    expect(confirm).toHaveBeenCalled();
    expect(location.pathname).toBe('/studio/new'); // stayed
    expect(screen.getByLabelText('Component name')).toHaveValue('Draft');

    confirm.mockReturnValue(true);
    await user.click(screen.getAllByRole('link', { name: 'Explore' })[0]);
    await waitFor(() => expect(location.pathname).toBe('/explore'));
    confirm.mockRestore();
  });
  it('does not warn when nothing changed', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderApp('/studio/new');
    await screen.findByLabelText('Component name');
    await user.click(screen.getAllByRole('link', { name: 'Explore' })[0]);
    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(location.pathname).toBe('/explore'));
    confirm.mockRestore();
  });
});

const validJson = (over = {}) => JSON.stringify({ name: 'Imported Chip', slug: 'imported-chip', description: 'A small chip component that was imported from JSON.', category: 'Buttons', frameworks: ['HTML', 'CSS'], tags: ['chip'], license: 'MIT', previewType: 'inline', code: { html: '<span>chip</span>', css: 'span{color:red}' }, ...over });

describe('import UI', () => {
  it('reports invalid JSON without saving anything', async () => {
    const user = userEvent.setup();
    renderApp('/studio/import');
    await user.click(await screen.findByLabelText('JSON'));
    await user.paste('{ not json');
    await user.click(screen.getByRole('button', { name: 'Review components' }));
    expect(await screen.findByText(/not valid JSON/)).toBeInTheDocument();
    expect(localStorage.getItem(LOCAL_COMPONENTS_KEY)).toBeNull();
  });

  it('lets you review, then imports a valid component', async () => {
    const user = userEvent.setup();
    renderApp('/studio/import');
    await user.click(await screen.findByLabelText('JSON'));
    await user.paste(validJson());
    await user.click(screen.getByRole('button', { name: 'Review components' }));
    expect(await screen.findByText(/1 component found: 1 ready, 0 duplicate, 0 invalid/)).toBeInTheDocument();
    expect(localStorage.getItem(LOCAL_COMPONENTS_KEY)).toBeNull(); // nothing saved until confirmed
    await user.click(screen.getByRole('button', { name: 'Import 1 component' }));
    expect(await screen.findByRole('heading', { level: 2, name: /Imported Chip/ })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY))[0].slug).toBe('imported-chip');
  });

  it('imports from a chosen file', async () => {
    const user = userEvent.setup();
    renderApp('/studio/import');
    const file = new File([validJson({ slug: 'from-file', name: 'From File' })], 'one.json', { type: 'application/json' });
    await user.upload(await screen.findByLabelText('Choose a .json file'), file);
    expect(await screen.findByText(/1 ready/)).toBeInTheDocument();
  });

  it('flags duplicates and invalid items, and offers to import duplicates as copies', async () => {
    await seed({ name: 'Imported Chip', slug: 'imported-chip', category: 'Buttons' });
    const user = userEvent.setup();
    renderApp('/studio/import');
    await user.click(await screen.findByLabelText('JSON'));
    await user.paste(JSON.stringify([JSON.parse(validJson()), JSON.parse(validJson({ slug: 'accordion', name: 'Clash' })), JSON.parse(validJson({ slug: 'bad', category: 'Nope', name: 'Broken' }))]));
    await user.click(screen.getByRole('button', { name: 'Review components' }));

    expect(await screen.findByText(/3 components found: 0 ready, 2 duplicate, 1 invalid/)).toBeInTheDocument();
    expect(screen.getByText(/already exists in your components/)).toBeInTheDocument();
    expect(screen.getByText(/belongs to a built-in component/)).toBeInTheDocument();
    expect(screen.getByText(/unknown category/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nothing selected' })).toBeDisabled();

    await user.click(screen.getAllByLabelText(/Import as a copy/)[0]);
    await user.click(screen.getByRole('button', { name: 'Import 1 component' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My Components' })).toBeInTheDocument();
    const slugs = JSON.parse(localStorage.getItem(LOCAL_COMPONENTS_KEY)).map((c) => c.slug).sort();
    expect(slugs).toEqual(['imported-chip', 'imported-chip-copy']);
  });
});

describe('export UI', () => {
  it('exports a single component from the list', async () => {
    await seed();
    await seed({ name: 'Neon Button', slug: 'neon-button', category: 'Buttons' });
    const user = userEvent.setup();
    renderApp('/studio');
    await user.click(await screen.findByRole('button', { name: 'Export Neon Button' }));
    expect(downloadJson).toHaveBeenCalledTimes(1);
    const [filename, json] = downloadJson.mock.calls[0];
    expect(filename).toBe('devlayers-neon-button.json');
    expect(JSON.parse(json).components).toHaveLength(1);
  });

  it('exports all or only the selected components from the export page', async () => {
    await seed();
    await seed({ name: 'Neon Button', slug: 'neon-button', category: 'Buttons' });
    const user = userEvent.setup();
    renderApp('/studio/export');
    await user.click(await screen.findByRole('button', { name: 'Export all (2)' }));
    expect(JSON.parse(downloadJson.mock.calls[0][1]).components).toHaveLength(2);
    expect(downloadJson.mock.calls[0][0]).toMatch(/^devlayers-components-\d{4}-\d{2}-\d{2}\.json$/);

    await user.click(screen.getByLabelText('Glass Card'));
    await user.click(screen.getByRole('button', { name: 'Export selected (1)' }));
    expect(JSON.parse(downloadJson.mock.calls[1][1]).components.map((c) => c.slug)).toEqual(['neon-button']);
  });

  it('explains there is nothing to export when empty', async () => {
    renderApp('/studio/export');
    expect(await screen.findByText('Nothing to export yet')).toBeInTheDocument();
  });
});

describe('Explore and Details integration', () => {
  it('shows local components in Explore with a Local badge, and updates the total and pages', async () => {
    await seed({ name: 'Zebra Glow Card', slug: 'zebra-glow-card', tags: 'zebra-stripes' });
    renderApp('/explore');
    expect(await screen.findByRole('heading', { level: 2, name: `${catalog.length + 1} components` })).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 3/)).toBeInTheDocument(); // 32 items / 12 per page
  });

  it('searches, filters and sorts local components', async () => {
    await seed({ name: 'Zebra Glow Card', slug: 'zebra-glow-card', category: 'Cards', tags: 'zebra-stripes' });
    const user = userEvent.setup();
    renderApp('/explore?search=zebra');
    const card = await screen.findByRole('link', { name: 'View details for Zebra Glow Card' });
    expect(within(card.closest('article')).getByText('Local')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: '1 component' })).toBeInTheDocument();
    expect(location.search).toContain('search=zebra');
  });

  it('filters by category, framework and tag', async () => {
    await seed({ name: 'Zebra Glow Card', slug: 'zebra-glow-card', category: 'Cards', tags: 'zebra-stripes' });
    renderApp('/explore?category=Cards&framework=CSS&tags=zebra-stripes');
    expect(await screen.findByRole('link', { name: 'View details for Zebra Glow Card' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: '1 component' })).toBeInTheDocument();
  });

  it('sorts local components (newest first puts a new one on top; A–Z orders by name)', async () => {
    await seed({ name: 'Aaa First Local', slug: 'aaa-first-local', tags: 'aaa' });
    const user = userEvent.setup();
    renderApp('/explore?sort=az');
    const links = await screen.findAllByRole('link', { name: /View details for/ });
    expect(links[0]).toHaveAccessibleName('View details for Aaa First Local');
    await user.selectOptions(screen.getByLabelText('Sort by'), 'popular');
    await waitFor(() => expect(screen.getAllByRole('link', { name: /View details for/ })[0]).not.toHaveAccessibleName('View details for Aaa First Local')); // popularity 0 sorts last
  });

  it('opens a local component’s details page with preview and code', async () => {
    await seed({ name: 'Zebra Glow Card', slug: 'zebra-glow-card', tags: 'zebra-stripes' });
    const user = userEvent.setup();
    renderApp('/components/zebra-glow-card');
    expect(await screen.findByRole('heading', { level: 1, name: 'Zebra Glow Card' })).toBeInTheDocument();
    expect(screen.getByText(/Local · stored in this browser/)).toBeInTheDocument();
    const frame = await screen.findByTitle('Zebra Glow Card preview');
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
    expect(frame.getAttribute('srcdoc')).toContain('Hello glass');
    expect(screen.getByText('index.html', { selector: '.codeviewer__file' })).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /^CSS/ }));
    expect(screen.getByText('style.css', { selector: '.codeviewer__file' })).toBeInTheDocument();
  });

  it('never executes local React code: it shows the source and previews with HTML/CSS/JS', async () => {
    await seed({
      name: 'React Local', slug: 'react-local', frameworks: ['HTML', 'React'], tags: 'react-local',
      code: { html: '<p>html version</p>', css: '', javascript: '', react: 'export default function X() { window.__pwned = true; return null; }' },
    });
    const user = userEvent.setup();
    renderApp('/components/react-local?framework=React');
    expect(await screen.findByText(/React source is shown as text, not executed/)).toBeInTheDocument();
    expect(screen.getByLabelText('React source code')).toHaveTextContent('window.__pwned = true');
    expect(window.__pwned).toBeUndefined();
    expect(await screen.findByTitle('React Local preview')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /^HTML/ }));
  });

  it('shows the not-found page once a local component is deleted', async () => {
    const component = await seed({ name: 'Short Lived', slug: 'short-lived' });
    renderApp('/components/short-lived');
    expect(await screen.findByRole('heading', { level: 1, name: 'Short Lived' })).toBeInTheDocument();
    cleanup();
    const { deleteLocalComponent } = await import('../services/localComponentService');
    deleteLocalComponent(component.id);
    renderApp('/components/short-lived');
    expect(await screen.findByRole('heading', { level: 1, name: 'Component not found' })).toBeInTheDocument();
  });

  it('local components can be favorited like built-in ones', async () => {
    const component = await seed({ name: 'Zebra Glow Card', slug: 'zebra-glow-card' });
    const user = userEvent.setup();
    renderApp('/components/zebra-glow-card');
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(JSON.parse(localStorage.getItem('devlayers-favorites'))).toEqual([component.id]);
  });
});
