/**
 * A catalog entry's `previewType` selects how its preview canvas is laid out.
 * Every canvas is 16:10 so cards keep identical dimensions; the virtual
 * `width` x `height` is scaled down to fit the card thumbnail.
 *
 *   inline  small elements (buttons, toggles) shown larger
 *   card    cards, forms, small widgets
 *   wide    navbars, tables, hero sections
 *   overlay components that open fixed-position layers (modals, drawers, menus)
 *   full    edge-to-edge surfaces (backgrounds, app shells)
 *
 * `detailHeight` is the height of the large preview on the details page.
 */
export const PREVIEW_PROFILES = {
  inline: { width: 480, height: 300, detailHeight: 300, flush: false },
  card: { width: 640, height: 400, detailHeight: 440, flush: false },
  wide: { width: 960, height: 600, detailHeight: 460, flush: false },
  overlay: { width: 640, height: 400, detailHeight: 460, flush: false },
  full: { width: 960, height: 600, detailHeight: 460, flush: true },
};

export const PREVIEW_TYPES = Object.keys(PREVIEW_PROFILES);

export function getPreviewProfile(previewType) {
  return PREVIEW_PROFILES[previewType] ?? PREVIEW_PROFILES.card;
}
