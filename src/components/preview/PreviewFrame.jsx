import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { buildPreviewDocument } from '../../utils/previewDocument';
import useInView from '../../hooks/useInView';
import cx from '../../utils/cx';
import './PreviewFrame.css';

// 16:10 virtual canvas. Wide enough that the responsive navbar stays in desktop mode.
const BASE_WIDTH = 680;
const BASE_HEIGHT = 425;

/**
 * Renders component code inside a sandboxed iframe.
 *
 *  - sandbox="allow-scripts" (no allow-same-origin): the preview runs in an
 *    opaque origin and cannot read the app's DOM, cookies or storage.
 *  - Community code is NEVER evaluated in the application context.
 *
 * variant="thumbnail"   fixed 680x425 canvas scaled to fit its container,
 *                       non-interactive, lazy-mounted (cards).
 * variant="interactive" fills its container at `height` (details page / playground).
 */
function PreviewFrame({ code, title, variant = 'thumbnail', height = 420, cssVars }) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(0.4);
  const isThumb = variant === 'thumbnail';
  const visible = useInView(wrapRef);

  const srcDoc = useMemo(() => buildPreviewDocument(code, { cssVars }), [code, cssVars]);

  useEffect(() => {
    if (!isThumb || !wrapRef.current) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      setScale(entry.contentRect.width / BASE_WIDTH);
    });
    observer.observe(wrapRef.current);
    return () => observer.disconnect();
  }, [isThumb]);

  return (
    <div
      ref={wrapRef}
      className={cx('preview', isThumb ? 'preview--thumb' : 'preview--interactive')}
      style={isThumb ? undefined : { height }}
    >
      {visible ? (
        <iframe
          className="preview__frame"
          title={title ? `${title} preview` : 'Component preview'}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          tabIndex={isThumb ? -1 : undefined}
          aria-hidden={isThumb ? true : undefined}
          style={
            isThumb
              ? { width: BASE_WIDTH, height: BASE_HEIGHT, transform: `scale(${scale})` }
              : undefined
          }
        />
      ) : (
        <div className="preview__skeleton" aria-hidden="true" />
      )}
    </div>
  );
}

export default memo(PreviewFrame);
