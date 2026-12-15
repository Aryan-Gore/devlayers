import { useCallback, useEffect, useMemo, useState } from 'react';
import PreviewFrame from '../preview/PreviewFrame';
import Icon from '../common/Icon';
import useDebounce from '../../hooks/useDebounce';
import cx from '../../utils/cx';
import './LivePreview.css';

const VIEWPORTS = [
  { id: 'desktop', label: 'Desktop', icon: 'monitor' },
  { id: 'mobile', label: 'Mobile', icon: 'phone' },
];

const PREVIEW_DELAY_MS = 400;

/**
 * Live preview of HTML + CSS + JavaScript while editing.
 *
 *  - Runs ONLY inside the sandboxed iframe (sandbox="allow-scripts", no same-origin, CSP): code
 *    never executes in this window. React source is never executed at all.
 *  - Re-renders 400 ms after the last keystroke, so typing stays smooth.
 *  - Desktop / Mobile (375 px) widths and a Refresh button that reloads the frame and re-runs scripts.
 *  - Runtime errors inside the frame are reported as plain text, never as HTML.
 */
export default function LivePreview({ code, previewType = 'card', title = 'Component' }) {
  const [viewport, setViewport] = useState('desktop');
  const [nonce, setNonce] = useState(0);
  const [errors, setErrors] = useState([]);

  const source = useMemo(() => ({ html: code.html ?? '', css: code.css ?? '', javascript: code.javascript ?? '' }), [code.html, code.css, code.javascript]);
  const debounced = useDebounce(source, PREVIEW_DELAY_MS);
  const settled = debounced === source;

  // New code or a manual refresh starts with a clean error list.
  useEffect(() => setErrors([]), [debounced, nonce]);

  const onError = useCallback((error) => {
    setErrors((list) => (list.some((item) => item.message === error.message) ? list : [...list.slice(-4), error]));
  }, []);

  const empty = debounced.html.trim() === '';

  return (
    <section className="livepreview" aria-label="Live preview">
      <div className="livepreview__bar">
        <h3 className="livepreview__title">Live preview</h3>
        <div className="livepreview__controls">
          <div className="livepreview__viewports" role="group" aria-label="Preview size">
            {VIEWPORTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cx('livepreview__vp', viewport === item.id && 'is-active')}
                aria-pressed={viewport === item.id}
                onClick={() => setViewport(item.id)}
              >
                <Icon name={item.icon} size={15} />
                {item.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setNonce((n) => n + 1)}>
            <Icon name="refresh" size={15} />
            Refresh
          </button>
        </div>
      </div>

      <div className="livepreview__stage" data-viewport={viewport} aria-busy={!settled}>
        {empty ? (
          <p className="livepreview__empty">Add HTML to see a live preview.</p>
        ) : (
          <div className="livepreview__frame">
            <PreviewFrame key={nonce} code={debounced} title={title} previewType={previewType} variant="interactive" onError={onError} />
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <ul className="livepreview__errors" role="alert" aria-label="Preview errors">
          {errors.map((error) => (
            <li key={error.message}>
              <Icon name="alert" size={15} />
              <span>
                {error.message}
                {error.line ? ` (line ${error.line})` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="livepreview__note">Runs in a sandboxed frame. React code is shown as source only and is never executed.</p>
    </section>
  );
}
