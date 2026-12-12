/**
 * Site-wide configuration: navigation, footer and social links.
 * Edit this file instead of touching components.
 */

export const NAV_LINKS = [
  { label: 'Explore', to: '/explore' },
  { label: 'Playground', to: '/playground' },
];

export const FOOTER_LINKS = {
  Product: [
    { label: 'Explore components', to: '/explore' },
    { label: 'Playground', to: '/playground' },
    { label: 'Submit a component', to: '/submit' },
  ],
  Popular: [
    { label: 'Buttons', to: '/explore?category=Buttons' },
    { label: 'Forms', to: '/explore?category=Forms' },
    { label: 'Navigation', to: '/explore?category=Navigation' },
    { label: 'Hero Sections', to: '/explore?category=Hero%20Sections' },
  ],
};

/** Replace these with your real profiles before launch. */
export const SOCIAL_LINKS = [
  { label: 'GitHub', href: 'https://github.com/', icon: 'github' },
  { label: 'X (Twitter)', href: 'https://x.com/', icon: 'x' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/', icon: 'linkedin' },
];
