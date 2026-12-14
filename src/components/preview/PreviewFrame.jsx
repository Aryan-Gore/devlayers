import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { buildPreviewDocument } from '../../utils/previewDocument';
import { getPreviewProfile } from '../../data/previewProfiles';
import useInView from '../../hooks/useInView';
import cx from '../../utils/cx';
import './PreviewFrame.css';

/**
 * Renders HTML/CSS/JavaScript in a sandboxed iframe.
 *
 *  - sandbox="allow-scripts" with NO allow-same-origin: the preview gets an
 *    opaque origin and cannot read the app's DOM, cookies or storage.
 *  - Nothing else is granted (no forms, popups, top navigation, downloads).
 *  - Code is never evaluated in the parent window.
 *
 * variant="thumbnail"   a fixed-size virtual canvas scaled to fit its box
 *                       (cards): non-interactive, lazy-mounted when scrolled near.
 * variant="interactive" fills its container at the profile's detail height.
 */
function PreviewFrame({ code, title, previewType, variant = 'thumbnail' }) {
  const wrapRef = useRef(null);
  const profile = getPreviewProfile(previewType);
  const isThumb = variant === 'thumbnail';
  const [scale, setScale] = useState(1);
  const visible = useInView(wrapRef);

  const srcDoc = useMemo(
    () => buildPreviewDocument(code, { flush: profile.flush }),
    [code, profile.flush],
  );

  // Measure before paint so the first frame is already scaled correctly.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (!isThumb || !wrap) return undefined;
    const update = () => setScale((wrap.clientWidth || profile.width) / profile.width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [isThumb, profile.width]);

  return (
    <div
      ref={wrapRef}
      className={cx('preview', isThumb ? 'preview--thumb' : 'preview--interactive')}
      style={isThumb ? undefined : { height: profile.detailHeight }}
    >
      {visible ? (
        <iframe
          className="preview__frame"
          title={`${title} preview`}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          tabIndex={isThumb ? -1 : undefined}
          aria-hidden={isThumb ? true : undefined}
          style={isThumb ? { width: profile.width, height: profile.height, transform: `scale(${scale})` } : undefined}
        />
      ) : (
        <div className="preview__skeleton skeleton" aria-hidden="true" />
      )}
    </div>
  );
}

export default memo(PreviewFrame);
