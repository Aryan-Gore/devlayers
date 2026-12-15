import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import CopyButton from '../code/CopyButton';
import { Tokens } from '../code/CodeBlock';
import { FRAMEWORKS } from '../../data/frameworks';
import cx from '../../utils/cx';
import './CodeEditor.css';

const INDENT = '  ';

/**
 * One editable code area: a transparent <textarea> on top of a syntax-highlighted
 * <pre>. The textarea owns typing, selection, undo and accessibility; the pre only
 * paints colors, so no heavyweight editor dependency is needed. Highlighting uses the
 * same lazy Prism chunk as the code viewer and is deferred so typing never waits on it.
 *
 * Keyboard: Tab inserts two spaces, Enter keeps the current indentation. Press Escape
 * to let the next Tab move focus out of the editor (so keyboard users are never trapped).
 */
function EditorPane({ id, label, language, value, onChange, invalid, describedBy, textareaRef }) {
  const highlightRef = useRef(null);
  const gutterRef = useRef(null);
  const pendingSelection = useRef(null);
  const releaseTab = useRef(false);
  const deferred = useDeferredValue(value);
  const [tokens, setTokens] = useState(null);

  useEffect(() => {
    let cancelled = false;
    import('../../utils/highlight')
      .then((module) => {
        if (!cancelled) setTokens(module.tokenize(deferred, language));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [deferred, language]);

  // Restore the caret after a programmatic edit (Tab / Enter).
  useLayoutEffect(() => {
    if (pendingSelection.current !== null && textareaRef.current) {
      textareaRef.current.setSelectionRange(pendingSelection.current, pendingSelection.current);
      pendingSelection.current = null;
    }
  });

  const syncScroll = (event) => {
    const { scrollTop, scrollLeft } = event.currentTarget;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = scrollTop;
  };

  const edit = (text, caret) => {
    pendingSelection.current = caret;
    onChange(text);
  };

  const onKeyDown = (event) => {
    const area = event.currentTarget;
    const { selectionStart: start, selectionEnd: end } = area;

    if (event.key === 'Escape') {
      releaseTab.current = true; // the next Tab moves focus instead of indenting
      return;
    }

    if (event.key === 'Tab' && !event.shiftKey && !releaseTab.current) {
      event.preventDefault();
      edit(value.slice(0, start) + INDENT + value.slice(end), start + INDENT.length);
    } else if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const indent = /^[ \t]*/.exec(value.slice(lineStart, start))[0];
      const insert = `\n${indent}`;
      edit(value.slice(0, start) + insert + value.slice(end), start + insert.length);
    }
    if (event.key !== 'Escape') releaseTab.current = false;
  };

  const lineCount = Math.max(value.split('\n').length, 1);

  return (
    <div className={cx('editor__pane', invalid && 'is-invalid')}>
      <div ref={gutterRef} className="editor__gutter" aria-hidden="true">
        {Array.from({ length: lineCount }, (_, i) => i + 1).join('\n')}
      </div>
      <div className="editor__surface">
        <pre ref={highlightRef} className="editor__highlight" aria-hidden="true">
          <code>
            {tokens ? <Tokens tokens={tokens} /> : value}
            {'\n'}
          </code>
        </pre>
        <textarea
          ref={textareaRef}
          id={id}
          className="editor__input"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          onScroll={syncScroll}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
          aria-label={label}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      </div>
    </div>
  );
}

/**
 * Four-tab code editor (HTML, CSS, JavaScript, React).
 * value: { html, css, javascript, react }   selected: framework names currently enabled
 * errors: validation messages keyed like 'code.html'
 */
export default function CodeEditor({ value, onChange, selected, errors = {}, idPrefix = 'editor' }) {
  const uid = useId();
  const [active, setActive] = useState(FRAMEWORKS[0].codeKey);
  const [confirmClear, setConfirmClear] = useState(false);
  const refs = useRef({});
  const tabRefs = useRef({});
  const clearTimer = useRef(null);

  useEffect(() => () => clearTimeout(clearTimer.current), []);
  useEffect(() => setConfirmClear(false), [active]);

  // When the parent reports an error on a tab, let it be reached by focusing that tab (see ComponentForm).
  const framework = FRAMEWORKS.find((item) => item.codeKey === active);
  const text = value[active] ?? '';
  const error = errors[`code.${active}`];
  const panelId = `${idPrefix}-${uid}-panel`;
  const errorId = `${idPrefix}-${uid}-error`;

  const moveTab = (index) => {
    const next = FRAMEWORKS[(index + FRAMEWORKS.length) % FRAMEWORKS.length];
    setActive(next.codeKey);
    tabRefs.current[next.codeKey]?.focus();
  };

  const onTabKeyDown = (event, index) => {
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: FRAMEWORKS.length - 1 };
    if (event.key in keys) {
      event.preventDefault();
      moveTab(keys[event.key]);
    }
  };

  const clear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      clearTimeout(clearTimer.current);
      clearTimer.current = setTimeout(() => setConfirmClear(false), 3500);
      return;
    }
    onChange(active, '');
    setConfirmClear(false);
    refs.current[active]?.focus();
  };

  const selectAll = useCallback(() => {
    refs.current[active]?.select();
  }, [active]);

  return (
    <div className="editor">
      <div className="editor__bar">
        <div className="editor__tabs" role="tablist" aria-label="Code language">
          {FRAMEWORKS.map((item, index) => {
            const isActive = item.codeKey === active;
            const hasError = Boolean(errors[`code.${item.codeKey}`]);
            const filled = (value[item.codeKey] ?? '').trim() !== '';
            return (
              <button
                key={item.codeKey}
                ref={(node) => {
                  tabRefs.current[item.codeKey] = node;
                }}
                type="button"
                role="tab"
                id={`${idPrefix}-${uid}-tab-${item.codeKey}`}
                aria-selected={isActive}
                aria-controls={panelId}
                tabIndex={isActive ? 0 : -1}
                className={cx('editor__tab', isActive && 'is-active', hasError && 'has-error')}
                onClick={() => setActive(item.codeKey)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {item.name}
                {hasError ? (
                  <span className="editor__flag editor__flag--error" title="This tab has a problem">
                    <span className="sr-only">has a problem</span>
                  </span>
                ) : (
                  filled && (
                    <span className="editor__flag" title="Has code">
                      <span className="sr-only">has code</span>
                    </span>
                  )
                )}
              </button>
            );
          })}
        </div>

        <div className="editor__actions">
          <CopyButton text={text} label="Copy" disabled={text.trim() === ''} onCopyFailed={selectAll} />
          <button type="button" className="btn btn--secondary btn--sm" onClick={clear} disabled={text === ''}>
            {confirmClear ? 'Click again to clear' : 'Clear'}
          </button>
        </div>
      </div>

      <div id={panelId} role="tabpanel" aria-labelledby={`${idPrefix}-${uid}-tab-${active}`}>
        <EditorPane
          key={active}
          id={`${idPrefix}-${active}`}
          label={`${framework.name} code (${framework.filename}). Press Escape, then Tab, to leave the editor.`}
          language={framework.language}
          value={text}
          onChange={(next) => onChange(active, next)}
          invalid={Boolean(error)}
          describedBy={error ? errorId : undefined}
          textareaRef={{
            get current() {
              return refs.current[active] ?? null;
            },
            set current(node) {
              refs.current[active] = node;
            },
          }}
        />
      </div>

      <p className="editor__hint">
        {selected.includes(framework.name) ? `${framework.name} is selected.` : `${framework.name} is not selected: tick it above to include this code.`}{' '}
        Tab indents · Esc then Tab leaves the editor.
      </p>
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
