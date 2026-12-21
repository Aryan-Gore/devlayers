import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Seo from '../components/common/Seo';
import CodeEditor from '../components/studio/CodeEditor';
import LivePreview from '../components/studio/LivePreview';
import { CATEGORY_NAMES } from '../data/categories';
import { FRAMEWORKS } from '../data/frameworks';
import { PREVIEW_TYPES } from '../data/previewProfiles';
import { LICENSES, LIMITS, emptyDraft, parseTags, slugify, validateDraft } from '../utils/componentValidator';
import { downloadJson } from '../utils/componentExporter';
import { loadBuiltinIdentities } from '../services/localComponentService';
import { buildSubmissionPayload, canSubmit, createSubmission, describeSubmissionError, isSubmissionsDisabled } from '../services/submissionService';
import { useToast } from '../context/ToastContext';
import useAsync from '../hooks/useAsync';
import useUnsavedChanges from '../hooks/useUnsavedChanges';
import '../components/studio/ComponentForm.css';
import './Community.css';

export const DRAFT_KEY = 'devlayers-contribution-draft';
const BUMPS = ['major', 'minor', 'patch'];

export const emptyContribution = () => ({ ...emptyDraft(), author: '', updatesSlug: '', versionBump: 'minor', versionDescription: '' });

export function loadContributionDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.name !== 'string') return null;
    return { ...emptyContribution(), ...parsed, code: { ...emptyContribution().code, ...(parsed.code ?? {}) } };
  } catch {
    return null; // storage blocked or corrupt: start fresh
  }
}

function storeDraft(draft) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

function clearDraft() {
  try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ }
}

/** Studio rules plus what only a public submission needs. Pure. */
export function validateContribution(draft, takenSlugs) {
  const updating = draft.updatesSlug.trim() !== '';
  const result = validateDraft(draft, { takenSlugs: updating ? new Map() : takenSlugs });
  const errors = { ...result.errors };
  const author = draft.author.trim();
  if (!author) errors.author = 'Enter the name you want shown as the author.';
  else if (author.length < 2 || author.length > 80) errors.author = 'The author name must be 2 to 80 characters.';
  else if (author.toLowerCase() === 'devlayers') errors.author = '"DevLayers" is reserved for official components.';
  if (updating) {
    if (draft.slug !== draft.updatesSlug.trim()) errors.slug = 'When updating, the slug must equal the slug of the component you are updating.';
    const note = draft.versionDescription.trim();
    if (note.length < 5 || note.length > 300) errors.versionDescription = 'Describe what changed (5 to 300 characters).';
  }
  return { errors, valid: Object.keys(errors).length === 0 };
}

function Field({ id, label, error, hint, counter, children }) {
  return (
    <div className="field">
      <div className="studioform__label-row">
        <label className="field__label" htmlFor={id}>{label}</label>
        {counter}
      </div>
      {children}
      {hint && !error && <p className="studioform__hint">{hint}</p>}
      {error && <p className="field__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export default function Contribute() {
  const navigate = useNavigate();
  const toast = useToast();
  const restored = useMemo(() => loadContributionDraft(), []);
  const [draft, setDraft] = useState(restored ?? emptyContribution());
  const [slugTouched, setSlugTouched] = useState(Boolean(restored?.slug));
  const [shown, setShown] = useState(false);          // show all validation messages
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(null);       // { message, details, field }
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(restored ?? emptyContribution()));
  const [submitted, setSubmitted] = useState(false);
  const summaryRef = useRef(null);

  const builtin = useAsync(async () => (await loadBuiltinIdentities()).builtinSlugs, []);
  const validation = useMemo(() => validateContribution(draft, builtin.data ?? new Map()), [draft, builtin.data]);

  const dirty = !submitted && JSON.stringify(draft) !== savedSnapshot;
  useUnsavedChanges(dirty);

  const errors = { ...(shown ? validation.errors : {}) };
  if (failure?.field === 'slug') errors.slug = failure.message;
  const problems = shown ? Object.entries(validation.errors) : [];

  const update = (patch) => {
    setFailure(null);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const toggleFramework = (name) => {
    const next = draft.frameworks.includes(name) ? draft.frameworks.filter((n) => n !== name) : [...draft.frameworks, name];
    update({ frameworks: FRAMEWORKS.filter((f) => next.includes(f.name)).map((f) => f.name) });
  };

  const saveDraft = () => {
    if (storeDraft(draft)) {
      setSavedSnapshot(JSON.stringify(draft));
      toast.show('Draft saved in this browser only.', { type: 'success' });
    } else {
      toast.show('Could not save the draft: browser storage is unavailable. Use Export JSON to keep your work.', { type: 'error', duration: 6000 });
    }
  };

  const validate = () => {
    setShown(true);
    if (validation.valid) toast.show('No problems found. The server will check everything again when you submit.', { type: 'success' });
    else requestAnimationFrame(() => summaryRef.current?.focus());
  };

  const exportJson = () => {
    const payload = buildSubmissionPayload(draft);
    downloadJson(`devlayers-submission-${draft.slug || 'draft'}.json`, JSON.stringify({ format: 'devlayers-submission', version: 1, submission: payload }, null, 2) + '\n');
  };

  const discard = () => {
    if (!window.confirm('Discard this draft and start again?')) return;
    clearDraft();
    const fresh = emptyContribution();
    setDraft(fresh);
    setSlugTouched(false);
    setShown(false);
    setFailure(null);
    setSavedSnapshot(JSON.stringify(fresh));
  };

  const submit = async (event) => {
    event.preventDefault();
    setShown(true);
    if (!validation.valid) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      const created = await createSubmission(draft);
      clearDraft();
      setSubmitted(true);
      navigate('/submissions/confirmation', { state: { submission: created } });
    } catch (error) {
      setFailure(isSubmissionsDisabled(error)
        ? { message: 'Community submissions are not enabled on this server.' }
        : describeSubmissionError(error));
      requestAnimationFrame(() => summaryRef.current?.focus());
    } finally {
      setSaving(false);
    }
  };

  const fieldProps = (id, field) => ({ id, className: 'input', 'aria-invalid': errors[field] ? true : undefined, 'aria-describedby': errors[field] ? `${id}-error` : undefined });
  const tags = parseTags(draft.tags);
  const apiReady = canSubmit();

  return (
    <div className="container community">
      <Seo title="Contribute a component" description="Submit a reusable component to DevLayers for review." path="/contribute" />
      <header className="community__head">
        <h1 className="community__title">Contribute a component</h1>
        <p className="community__lead">
          Build it, preview it live, and submit it for review. A moderator checks every submission; nothing is
          public until it is approved and published. Already have a tracking token? <Link to="/submissions/status">Check a submission</Link>.
        </p>
      </header>

      <p className="community__notice">
        There are no accounts yet. The author name is only a display label and is <strong>not verified</strong>. When you submit you get a
        tracking token; save it, because it is shown once and cannot be recovered.
      </p>
      {!apiReady && (
        <p className="community__notice community__notice--warn" role="status">
          Submitting needs the DevLayers API (set VITE_API_BASE_URL). You can still write, preview, validate, save a draft and export JSON.
        </p>
      )}
      {restored && <p className="community__notice" role="status">Your saved draft was restored.</p>}

      <form className="studioform" onSubmit={submit} noValidate>
        {(problems.length > 0 || failure) && (
          <div ref={summaryRef} className="studioform__summary" role="alert" tabIndex={-1}>
            <h2 className="studioform__summary-title">
              {failure ? failure.message : problems.length === 1 ? 'There is 1 problem to fix' : `There are ${problems.length} problems to fix`}
            </h2>
            <p>Nothing was lost: your work is still here.</p>
            <ul>
              {failure?.details?.map((detail) => <li key={detail}>{detail}</li>)}
              {!failure && problems.map(([field, message]) => <li key={field}>{message}</li>)}
            </ul>
          </div>
        )}

        <section className="studioform__card" aria-labelledby="c-details">
          <h2 id="c-details" className="studioform__heading">Details</h2>
          <div className="studioform__grid">
            <Field id="c-name" label="Component name" error={errors.name} counter={<span className="studioform__counter">{draft.name.trim().length}/{LIMITS.name}</span>}>
              <input {...fieldProps('c-name', 'name')} value={draft.name} autoComplete="off" required
                onChange={(e) => update(slugTouched ? { name: e.target.value } : { name: e.target.value, slug: slugify(e.target.value) })} />
            </Field>
            <Field id="c-slug" label="Slug" error={errors.slug} hint={`Public URL: /components/${draft.slug || 'your-slug'}`}>
              <input {...fieldProps('c-slug', 'slug')} value={draft.slug} autoComplete="off" spellCheck={false} required
                onChange={(e) => { setSlugTouched(true); update({ slug: e.target.value }); }} />
            </Field>
          </div>
          <Field id="c-description" label="Description" error={errors.description}
            counter={<span className="studioform__counter">{draft.description.trim().length}/{LIMITS.descriptionMax}</span>}>
            <textarea {...fieldProps('c-description', 'description')} rows={3} value={draft.description} onChange={(e) => update({ description: e.target.value })} required />
          </Field>
          <div className="studioform__grid studioform__grid--3">
            <Field id="c-category" label="Category" error={errors.category}>
              <select {...fieldProps('c-category', 'category')} className="select" value={draft.category} onChange={(e) => update({ category: e.target.value })} required>
                <option value="">Choose a category…</option>
                {CATEGORY_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </Field>
            <Field id="c-license" label="License" error={errors.license}>
              <select {...fieldProps('c-license', 'license')} className="select" value={draft.license} onChange={(e) => update({ license: e.target.value })}>
                {LICENSES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </Field>
            <Field id="c-previewType" label="Preview type" error={errors.previewType}>
              <select {...fieldProps('c-previewType', 'previewType')} className="select" value={draft.previewType} onChange={(e) => update({ previewType: e.target.value })}>
                {PREVIEW_TYPES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </Field>
          </div>
          <div className="studioform__grid">
            <Field id="c-author" label="Author display name" error={errors.author} hint="Shown publicly. Not verified.">
              <input {...fieldProps('c-author', 'author')} value={draft.author} autoComplete="off" maxLength={80} onChange={(e) => update({ author: e.target.value })} required />
            </Field>
            <Field id="c-tags" label="Tags" error={errors.tags} hint="Separate tags with commas, e.g. glass, modern.">
              <input {...fieldProps('c-tags', 'tags')} value={draft.tags} autoComplete="off" onChange={(e) => update({ tags: e.target.value })} />
              {tags.length > 0 && <ul className="studioform__tags" aria-label="Parsed tags">{tags.map((t) => <li key={t} className="badge badge--accent">{t}</li>)}</ul>}
            </Field>
          </div>
          <fieldset className="studioform__frameworks">
            <legend className="field__label">Supported frameworks</legend>
            <div className="studioform__checks">
              {FRAMEWORKS.map((framework) => (
                <label key={framework.name} className="studioform__check">
                  <input type="checkbox" checked={draft.frameworks.includes(framework.name)} onChange={() => toggleFramework(framework.name)} />
                  {framework.name}
                </label>
              ))}
            </div>
            {errors.frameworks && <p className="field__error">{errors.frameworks}</p>}
          </fieldset>

          <details className="community__update">
            <summary>This is a new version of an existing component</summary>
            <div className="studioform__grid">
              <Field id="c-updates" label="Slug of the component to update" hint="Leave empty for a brand-new component.">
                <input {...fieldProps('c-updates', 'updatesSlug')} value={draft.updatesSlug} autoComplete="off" onChange={(e) => update({ updatesSlug: e.target.value, ...(e.target.value ? { slug: e.target.value } : {}) })} />
              </Field>
              <Field id="c-bump" label="Version bump">
                <select id="c-bump" className="select" value={draft.versionBump} onChange={(e) => update({ versionBump: e.target.value })}>
                  {BUMPS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </Field>
            </div>
            <Field id="c-vdesc" label="What changed?" error={errors.versionDescription}>
              <input {...fieldProps('c-vdesc', 'versionDescription')} value={draft.versionDescription} onChange={(e) => update({ versionDescription: e.target.value })} />
            </Field>
          </details>
        </section>

        <div className="studioform__work">
          <section className="studioform__card" aria-labelledby="c-code">
            <h2 id="c-code" className="studioform__heading">Code</h2>
            <CodeEditor value={draft.code} onChange={(key, text) => update({ code: { ...draft.code, [key]: text } })} selected={draft.frameworks} errors={shown ? validation.errors : {}} />
          </section>
          <div className="studioform__side">
            <LivePreview code={draft.code} previewType={draft.previewType} title={draft.name || 'Component'} />
          </div>
        </div>

        <div className="community__actions">
          <button type="button" className="btn btn--secondary" onClick={discard}>Discard draft</button>
          <button type="button" className="btn btn--secondary" onClick={saveDraft}>Save draft</button>
          <button type="button" className="btn btn--secondary" onClick={validate}>Validate</button>
          <button type="button" className="btn btn--secondary" onClick={exportJson}>Export JSON</button>
          <button type="submit" className="btn btn--primary" disabled={saving || !apiReady} aria-busy={saving || undefined}>
            {saving ? 'Submitting…' : 'Submit for review'}
          </button>
        </div>
      </form>
    </div>
  );
}
