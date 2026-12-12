/**
 * The 15 component categories. `name` must match the `category` field used in
 * data/components/*.js. `icon` is a key of components/common/Icon.
 */
export const CATEGORIES = [
  { name: 'Buttons', icon: 'buttons', description: 'Actions, toggles and button groups' },
  { name: 'Cards', icon: 'cards', description: 'Content, pricing and profile cards' },
  { name: 'Navigation', icon: 'navigation', description: 'Navbars, sidebars and breadcrumbs' },
  { name: 'Forms', icon: 'forms', description: 'Inputs, validation and sign-in flows' },
  { name: 'Modals', icon: 'modals', description: 'Dialogs, drawers and confirmations' },
  { name: 'Loaders', icon: 'loaders', description: 'Spinners, skeletons and progress' },
  { name: 'Tooltips', icon: 'tooltips', description: 'Hints and popovers' },
  { name: 'Dropdowns', icon: 'dropdowns', description: 'Menus and select lists' },
  { name: 'Tables', icon: 'tables', description: 'Sortable, dense data tables' },
  { name: 'Dashboard Components', icon: 'dashboard', description: 'Stat cards and KPI widgets' },
  { name: 'Animations', icon: 'animations', description: 'Micro-interactions and motion' },
  { name: 'Background Effects', icon: 'background', description: 'Grids, dots and patterns' },
  { name: 'Hero Sections', icon: 'hero', description: 'Landing page headers' },
  { name: 'Footers', icon: 'footers', description: 'Site footers and link groups' },
  { name: 'Charts', icon: 'charts', description: 'Lightweight data visualizations' },
];

export const CATEGORY_NAMES = CATEGORIES.map((c) => c.name);
