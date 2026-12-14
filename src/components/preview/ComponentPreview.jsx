import PreviewFrame from './PreviewFrame';
import ReactPreview from './ReactPreview';
import ErrorBoundary from '../common/ErrorBoundary';
import './ComponentPreview.css';

/**
 * The large preview on the details page. The selected framework decides what
 * runs: React shows the real React implementation, everything else shows the
 * HTML/CSS/JS version in the sandboxed iframe.
 */
export default function ComponentPreview({ component, framework }) {
  const isReact = framework === 'React';

  return (
    <section className="cpreview" aria-label="Live preview">
      <div className="cpreview__bar">
        <span className="cpreview__dots" aria-hidden="true"><i /><i /><i /></span>
        <p className="cpreview__label">
          Live preview
          <span>{isReact ? 'React · isolated shadow root' : 'HTML + CSS + JavaScript · sandboxed iframe'}</span>
        </p>
      </div>

      <ErrorBoundary
        resetKey={`${component.slug}-${framework}`}
        fallback={<p className="cpreview__error" role="alert">The preview could not be displayed.</p>}
      >
        {isReact ? (
          <ReactPreview slug={component.slug} css={component.code.css} previewType={component.previewType} title={component.name} />
        ) : (
          <PreviewFrame code={component.code} title={component.name} previewType={component.previewType} variant="interactive" />
        )}
      </ErrorBoundary>
    </section>
  );
}
