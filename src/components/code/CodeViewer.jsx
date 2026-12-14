import { useRef } from 'react';
import CodeBlock from './CodeBlock';
import CopyButton from './CopyButton';
import { getFramework } from '../../data/frameworks';
import './CodeViewer.css';

/**
 * Shows the code for the SELECTED framework and copies exactly that code.
 * Handles missing code gracefully and provides a select-for-manual-copy
 * fallback when the clipboard is unavailable.
 */
export default function CodeViewer({ component, framework, panelId, labelledBy }) {
  const blockRef = useRef(null);
  const meta = getFramework(framework);
  const code = meta ? component.code[meta.codeKey] ?? '' : '';
  const hasCode = code.trim() !== '';

  const selectCode = () => {
    const node = blockRef.current;
    if (!node) return;
    window.getSelection()?.selectAllChildren(node);
    node.focus();
  };

  return (
    <section className="codeviewer" id={panelId} role="tabpanel" aria-labelledby={labelledBy}>
      <div className="codeviewer__bar">
        <p className="codeviewer__file">{meta?.filename ?? framework}</p>
        <CopyButton text={code} label={`Copy ${framework}`} disabled={!hasCode} onCopyFailed={selectCode} />
      </div>

      {hasCode ? (
        <CodeBlock ref={blockRef} code={code} language={meta.language} label={`${framework} source code`} />
      ) : (
        <p className="codeviewer__empty">No {framework} code is available for this component.</p>
      )}
    </section>
  );
}
