/**
 * The 12 catalog categories. `name` must match the `category` field in
 * src/catalog/<slug>/meta.json. `icon` is a key of components/common/Icon.
 */
export const CATEGORIES = [
  { name: 'Buttons', icon: 'buttons', description: 'Actions, toggles and button groups' },
  { name: 'Cards', icon: 'cards', description: 'Content, pricing and profile cards' },
  { name: 'Navigation', icon: 'navigation', description: 'Navbars, tabs and menus' },
  { name: 'Forms', icon: 'forms', description: 'Inputs, switches and validation' },
  { name: 'Loaders', icon: 'loaders', description: 'Spinners, skeletons and progress' },
  { name: 'Modals', icon: 'modals', description: 'Dialogs, drawers and overlays' },
  { name: 'Tooltips', icon: 'tooltips', description: 'Hints and popovers' },
  { name: 'Background Effects', icon: 'background', description: 'Grids, spotlights and patterns' },
  { name: 'Animations', icon: 'animations', description: 'Micro-interactions and motion' },
  { name: 'Layouts', icon: 'layouts', description: 'Heroes, footers, grids and app shells' },
  { name: 'Dashboards', icon: 'dashboards', description: 'Stat cards, charts and metrics' },
  { name: 'Advanced Components', icon: 'advanced', description: 'Tables, accordions and command menus' },
];

export const CATEGORY_NAMES = CATEGORIES.map((category) => category.name);
