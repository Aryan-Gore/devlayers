import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getPreviewProfile } from '../../data/previewProfiles';
import ErrorBoundary from '../common/ErrorBoundary';
import { loadReactPreview } from './reactDemos';
import './ReactPreview.css';

/**
 * Base styles inside the shadow root. `contain: layout paint` makes the host
 * the containing block for position:fixed descendants (modals, drawers), so
 * overlays stay inside the preview box instead of covering the page.
 */
const SHADOW_BASE = `
:host{display:block;width:100%;height:100%;contain:layout paint;overflow:auto;background:#F9FAFB;color:#111827;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;font-size:16px;line-height:1.5}
*,*::before,*::after{box-sizing:border-box}
button,input,select,textarea{font:inherit}
.rp-canvas{display:flex;align-items:center;justify-content:center;min-height:100%;padding:24px}
.rp-canvas--flush{display:block;padding:0;height:100%}
.rp-error{padding:24px;color:#BE123C;font-size:14px}
`;

function PreviewFallback() {
  return <p className="rp-error">This React preview crashed. The source code below is unaffected.</p>;
}

/**
 * Renders the component's REAL React implementation (the same file shown in
 * the React tab) inside an open shadow root, which isolates its CSS from the
 * app and the app's CSS from it. First-party code only: see reactDemos.js.
 */
export default function ReactPreview({ slug, css, previewType, title }) {
  const hostRef = useRef(null);
  const [shadow, setShadow] = useState(null);
  const [Demo, setDemo] = useState(null);
  const [failed, setFailed] = useState(false);
  const profile = getPreviewProfile(previewType);

  useLayoutEffect(() => {
    const host = hostRef.current;
    setShadow(host.shadowRoot ?? host.attachShadow({ mode: 'open' }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setDemo(null);
    setFailed(false);
    loadReactPreview(slug).then(
      (component) => !cancelled && setDemo(() => component),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <div className="reactpreview" style={{ height: profile.detailHeight }}>
      <div ref={hostRef} className="reactpreview__host" role="region" aria-label={`${title} React preview`}>
        {shadow && Demo &&
          createPortal(
            <>
              <style>{SHADOW_BASE + css}</style>
              <div className={profile.flush ? 'rp-canvas rp-canvas--flush' : 'rp-canvas'}>
                <ErrorBoundary resetKey={slug} fallback={<PreviewFallback />}>
                  <Demo />
                </ErrorBoundary>
              </div>
            </>,
            shadow,
          )}
      </div>
      {!Demo && !failed && <div className="reactpreview__loading skeleton" aria-hidden="true" />}
      {failed && <p className="reactpreview__error" role="alert">No React preview is available for this component.</p>}
    </div>
  );
}
