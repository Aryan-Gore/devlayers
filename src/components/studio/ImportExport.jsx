import { useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../common/Icon';
import StateMessage from '../common/StateMessage';
import { useToast } from '../../context/ToastContext';
import { useLocalComponents } from '../../hooks/useLocalComponents';
import { createId, getTakenIdentities, importLocalComponents } from '../../services/localComponentService';
import { isApiEnabled } from '../../services/apiClient';
import { IMPORT_MODES, describeSubmitError, submitComponents } from '../../services/adminImportService';
import { MAX_IMPORT_BYTES, makeUniqueSlug, parseImportText, reviewImport } from '../../utils/componentImporter';
import { downloadJson, serializeExport } from '../../utils/componentExporter';
import { pluralize } from '../../utils/formatters';
import cx from '../../utils/cx';
import './ImportExport.css';

/** Reads a File as text (Blob.text() where available, FileReader otherwise). */
function readFileText(file) {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

const STATUS_LABEL = { ok: 'Ready', conflict: 'Duplicate', invalid: 'Invalid' };

/**
 * Import: choose a file or paste JSON -> validate -> REVIEW -> save the selected components.
 * Imported data is inert text: nothing is executed, and nothing is saved until you confirm.
 */
export function ImportComponents() {
  const navigate = useNavigate();
  const toast = useToast();
  const textId = useId();
  const fileRef = useRef(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState(null); // [{...reviewItem, selected, asCopy}]
  const [busy, setBusy] = useState(false);

  const startReview = async (source) => {
    setError('');
    setReview(null);
    const parsed = parseImportText(source);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    const { takenSlugs, takenIds } = await getTakenIdentities();
    const items = reviewImport(parsed.items, { takenSlugs, takenIds, makeId: createId });
    setReview(items.map((item) => ({ ...item, selected: item.status === 'ok', asCopy: false })));
  };

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setError('The file is larger than 2 MB. Split it into smaller files.');
      return;
    }
    try {
      const content = await readFileText(file);
      setText(content);
      await startReview(content);
    } catch {
      setError('That file could not be read.');
    }
  };

  const patch = (index, change) => setReview((list) => list.map((item) => (item.index === index ? { ...item, ...change } : item)));

  const chosen = useMemo(() => (review ?? []).filter((item) => item.selected && (item.status === 'ok' || (item.status === 'conflict' && item.asCopy))), [review]);

  const commit = async () => {
    setBusy(true);
    // Re-resolve copies against what exists right now, then save everything in ONE write.
    const { takenSlugs } = await getTakenIdentities();
    const claimed = new Set(takenSlugs.keys());
    const entries = chosen.map((item) => {
      const slug = item.status === 'conflict' ? makeUniqueSlug(item.slug, claimed) : item.component.slug;
      claimed.add(slug);
      return { ...item.component, slug };
    });
    const result = await importLocalComponents(entries);
    setBusy(false);

    if (result.ok) {
      const skipped = result.skipped.length ? ` ${pluralize(result.skipped.length, 'item')} skipped.` : '';
      toast.show(`Imported ${pluralize(result.added.length, 'component')}.${skipped}`, { type: 'success' });
      if (!result.persisted) toast.show('Browser storage is unavailable, so imported components will be lost when you close the tab.', { type: 'error', duration: 7000 });
      navigate('/studio');
    } else {
      setError(`Nothing was imported. ${result.skipped[0]?.reason ?? ''}`.trim());
    }
  };

  const counts = review ? { ok: review.filter((i) => i.status === 'ok').length, conflict: review.filter((i) => i.status === 'conflict').length, invalid: review.filter((i) => i.status === 'invalid').length } : null;

  return (
    <div className="impex">
      <p className="impex__intro">
        Import a JSON file exported from Studio, a single component object, or an array of components. You’ll review everything before anything is saved.
        Code in the file is treated as plain text and is never run.
      </p>

      <section className="impex__card" aria-labelledby="import-source">
        <h2 id="import-source" className="impex__heading">1. Choose your JSON</h2>
        <div className="impex__row">
          <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" id="import-file" onChange={onFile} />
          <label htmlFor="import-file" className="btn btn--secondary" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), fileRef.current?.click())}>
            <Icon name="upload" size={16} />
            Choose a .json file
          </label>
          <span className="impex__or">or paste it below</span>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={textId}>JSON</label>
          <textarea id={textId} className="input impex__textarea" rows={8} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "format": "devlayers-components", "version": 1, "components": [ … ] }' />
        </div>
        <div>
          <button type="button" className="btn btn--primary" onClick={() => startReview(text)} disabled={text.trim() === ''}>Review components</button>
        </div>
        {error && <p className="field__error" role="alert">{error}</p>}
      </section>

      {review && (
        <section className="impex__card" aria-labelledby="import-review">
          <h2 id="import-review" className="impex__heading">2. Review</h2>
          <p role="status">
            {pluralize(review.length, 'component')} found: {counts.ok} ready, {counts.conflict} duplicate, {counts.invalid} invalid.
          </p>

          <ul className="impex__list">
            {review.map((item) => {
              const importable = item.status === 'ok' || item.status === 'conflict';
              const id = `review-${item.index}`;
              return (
                <li key={item.index} className={cx('impex__item', `is-${item.status}`)}>
                  <div className="impex__item-head">
                    <input
                      type="checkbox"
                      id={id}
                      checked={item.selected && (item.status === 'ok' || item.asCopy)}
                      disabled={!importable || (item.status === 'conflict' && !item.asCopy)}
                      onChange={(e) => patch(item.index, { selected: e.target.checked })}
                    />
                    <label htmlFor={id} className="impex__name">{item.name}</label>
                    <span className={cx('badge', item.status === 'ok' && 'badge--accent')}>{STATUS_LABEL[item.status]}</span>
                  </div>
                  <p className="impex__slug">slug: <code>{item.slug || '(missing)'}</code></p>

                  {item.status === 'conflict' && (
                    <div className="impex__detail">
                      <ul>{item.conflicts.map((message) => <li key={message}>{message}</li>)}</ul>
                      <label className="impex__copy">
                        <input type="checkbox" checked={item.asCopy} onChange={(e) => patch(item.index, { asCopy: e.target.checked, selected: e.target.checked })} />
                        Import as a copy (new id, slug becomes <code>{item.component.slug}</code>)
                      </label>
                    </div>
                  )}
                  {item.status === 'invalid' && (
                    <ul className="impex__detail impex__problems">{item.problems.map((message) => <li key={message}>{message}</li>)}</ul>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="impex__row">
            <button type="button" className="btn btn--primary" onClick={commit} disabled={chosen.length === 0 || busy} aria-busy={busy || undefined}>
              {chosen.length === 0 ? 'Nothing selected' : `Import ${pluralize(chosen.length, 'component')}`}
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => setReview(null)}>Discard review</button>
          </div>
        </section>
      )}
    </div>
  );
}

/** Export one, several or all local components as a JSON file. */
const STATUS_LABELS = {
  IMPORTED: 'Imported',
  WOULD_IMPORT: 'Would import',
  SKIPPED_DUPLICATE: 'Skipped (already exists)',
  INVALID: 'Invalid',
  NOT_IMPORTED: 'Not imported',
};

/** Owner-only: sends the selected local components to the backend's controlled import. */
function SubmitToBackend({ components }) {
  const toast = useToast();
  const tokenId = useId();
  const modeId = useId();
  const [token, setToken] = useState('');
  const [mode, setMode] = useState('skip-duplicates');
  const [dryRun, setDryRun] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const submit = async () => {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const outcome = await submitComponents(components, { token: token.trim(), mode, dryRun });
      setResult(outcome);
      if (!outcome.rejected && !dryRun && outcome.report.imported > 0) {
        toast.show(`Imported ${pluralize(outcome.report.imported, 'component')} into the catalog`, { type: 'success' });
      }
    } catch (failure) {
      setError(describeSubmitError(failure));
    } finally {
      setBusy(false);
    }
  };

  const report = result?.report;
  return (
    <section className="impex__card" aria-labelledby="submit-backend">
      <h2 id="submit-backend" className="impex__heading">Submit to the catalog (admin)</h2>
      <p className="impex__intro">
        Sends the {pluralize(components.length, 'selected component')} to the server&rsquo;s controlled import. It needs the admin
        token configured on the server. The token stays in this page&rsquo;s memory only. Existing components are never overwritten.
      </p>
      <div className="field">
        <label className="field__label" htmlFor={tokenId}>Admin token</label>
        <input id={tokenId} type="password" className="input" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={modeId}>If something is wrong</label>
        <select id={modeId} className="input" value={mode} onChange={(e) => setMode(e.target.value)}>
          {IMPORT_MODES.map((option) => <option key={option.value} value={option.value}>{option.label}: {option.description}</option>)}
        </select>
      </div>
      <label className="impex__copy">
        <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} />
        Dry run (check only, write nothing)
      </label>
      <div className="impex__row">
        <button type="button" className="btn btn--primary" onClick={submit} disabled={busy || token.trim() === '' || components.length === 0} aria-busy={busy || undefined}>
          {busy ? 'Submitting…' : dryRun ? 'Check with server' : 'Submit to catalog'}
        </button>
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      {report && (
        <div className="impex__report" role="status" aria-label="Import report">
          <p>
            <strong>{result.rejected ? 'Nothing was imported (strict mode).' : report.dryRun ? 'Dry run finished.' : 'Import finished.'}</strong>{' '}
            {report.imported} {report.dryRun ? 'would be imported' : 'imported'}, {report.skipped} skipped, {report.invalid} invalid.
          </p>
          <ul className="impex__list">
            {report.items.map((item) => (
              <li key={`${item.index}-${item.slug}`} className="impex__item">
                <code className="impex__slug">{item.slug ?? `#${item.index + 1}`}</code> {STATUS_LABELS[item.status] ?? item.status}
                {item.messages?.length > 0 && <ul className="impex__detail impex__problems">{item.messages.map((message) => <li key={message}>{message}</li>)}</ul>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function ExportComponents() {
  const components = useLocalComponents();
  const toast = useToast();
  const [unselected, setUnselected] = useState(() => new Set());

  const selected = components.filter((component) => !unselected.has(component.id));

  const toggle = (id) =>
    setUnselected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const run = (list) => {
    const { filename, json } = serializeExport(list);
    downloadJson(filename, json);
    toast.show(`Exported ${pluralize(list.length, 'component')} to ${filename}`, { type: 'success' });
  };

  if (components.length === 0) {
    return (
      <StateMessage
        icon="fileJson"
        title="Nothing to export yet"
        description="Create or import a component first. Only components you created in Studio can be exported."
        actions={[{ label: 'Create component', to: '/studio/new', variant: 'primary', icon: 'plus' }]}
      />
    );
  }

  return (
    <div className="impex">
      <p className="impex__intro">Export your local components as a JSON file you can back up, share or import in another browser.</p>
      <section className="impex__card" aria-labelledby="export-list">
        <h2 id="export-list" className="impex__heading">Choose components</h2>
        <ul className="impex__list">
          {components.map((component) => (
            <li key={component.id} className="impex__item">
              <div className="impex__item-head">
                <input type="checkbox" id={`export-${component.id}`} checked={!unselected.has(component.id)} onChange={() => toggle(component.id)} />
                <label htmlFor={`export-${component.id}`} className="impex__name">{component.name}</label>
                <code className="impex__slug">{component.slug}</code>
              </div>
            </li>
          ))}
        </ul>
        <div className="impex__row">
          <button type="button" className="btn btn--primary" onClick={() => run(selected)} disabled={selected.length === 0}>
            <Icon name="download" size={16} />
            Export {selected.length === components.length ? `all (${components.length})` : `selected (${selected.length})`}
          </button>
        </div>
      </section>
      {isApiEnabled() && <SubmitToBackend components={selected} />}
    </div>
  );
}
