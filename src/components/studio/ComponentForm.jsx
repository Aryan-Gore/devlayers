import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CodeEditor from './CodeEditor';
import LivePreview from './LivePreview';
import { CATEGORY_NAMES } from '../../data/categories';
import { FRAMEWORKS } from '../../data/frameworks';
import { PREVIEW_TYPES } from '../../data/previewProfiles';
import { LICENSES, LIMITS, parseTags, slugify, validateDraft } from '../../utils/componentValidator';
import { getTakenIdentities, slugOwner } from '../../services/localComponentService';
import { useLocalVersion } from '../../hooks/useLocalComponents';
import useAsync from '../../hooks/useAsync';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import cx from '../../utils/cx';
import './ComponentForm.css';

const PREVIEW_TYPE_HELP = {
  inline: 'Small elements such as buttons and toggles',
  card: 'Cards, forms and small widgets',
  wide: 'Navbars, tables and hero sections',
  overlay: 'Modals, drawers and menus (fixed-position layers)',
  full: 'Edge-to-edge surfaces such as backgrounds',
};

function Field({ id, label, error, hint, children, counter }) {
  return (
    <div className="field">
      <div className="studioform__label-row">
        <label className="field__label" htmlFor={id}>{label}</label>
        {counter}
      </div>
      {children}
      {hint && !error && <p className="studioform__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/**
 * Create / edit form. Owns the draft, shows inline validation, warns about unsaved
 * changes and NEVER clears the draft when validation or saving fails.
 *
 * onSave(draft) must resolve to { ok: true } or { ok: false, errors } (see saveLocalComponent).
 */
export default function ComponentForm({ initial, currentId = null, mode = 'create', onSave, onCancel }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(mode === 'edit' || initial.slug !== '');
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const summaryRef = useRef(null);

  const localVersion = useLocalVersion();
  const taken = useAsync(() => getTakenIdentities(), [localVersion]);

  const validation = useMemo(
    () => validateDraft(draft, { takenSlugs: taken.data?.takenSlugs, currentId, ownerOf: (slug) => slugOwner(slug) }),
    [draft, taken.data, currentId],
  );

  const dirty = !saved && JSON.stringify(draft) !== JSON.stringify(initial);
  const confirmLeave = useUnsavedChanges(dirty);

  const visible = (field) => submitted || touched[field];
  const errors = { ...serverErrors };
  for (const { field, message } of validation.messages) {
    if (field.startsWith('code.') ? submitted : visible(field)) errors[field] ??= message;
  }
  const summary = submitted ? Object.entries({ ...Object.fromEntries(validation.messages.map((m) => [m.field, m.message])), ...serverErrors }) : [];

  const update = (patch) => {
    setServerErrors({});
    setDraft((current) => ({ ...current, ...patch }));
  };
  const touch = (field) => setTouched((current) => ({ ...current, [field]: true }));

  const onName = (name) => update(slugTouched ? { name } : { name, slug: slugify(name) });
  const onSlug = (slug) => {
    setSlugTouched(true);
    update({ slug });
  };
  const toggleFramework = (name) => {
    const next = draft.frameworks.includes(name) ? draft.frameworks.filter((item) => item !== name) : [...draft.frameworks, name];
    update({ frameworks: FRAMEWORKS.filter((item) => next.includes(item.name)).map((item) => item.name) });
  };
  const onCode = (key, text) => update({ code: { ...draft.code, [key]: text } });

  const submit = async (event) => {
    event.preventDefault();
    setSubmitted(true);
    if (!validation.valid) {
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }
    setSaving(true);
    const result = await onSave(draft);
    setSaving(false);
    if (result.ok) {
      setSaved(true); // the draft is now persisted: no unsaved-changes prompt while navigating away
    } else {
      setServerErrors(result.errors ?? { _form: 'The component could not be saved.' });
      requestAnimationFrame(() => summaryRef.current?.focus());
    }
  };

  const cancel = () => {
    if (confirmLeave()) (onCancel ?? (() => navigate('/studio')))();
  };

  const tags = parseTags(draft.tags);
  const descLength = draft.description.trim().length;
  const fieldProps = (id, field) => ({
    id,
    className: 'input',
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${id}-error` : `${id}-hint`,
    onBlur: () => touch(field),
  });

  return (
    <form className="studioform" onSubmit={submit} noValidate>
      {summary.length > 0 && (
        <div ref={summaryRef} className="studioform__summary" role="alert" tabIndex={-1}>
          <h2 className="studioform__summary-title">
            {summary.length === 1 ? 'There is 1 problem to fix' : `There are ${summary.length} problems to fix`}
          </h2>
          <p>Nothing was lost: your work is still here.</p>
          <ul>
            {summary.map(([field, message]) => (
              <li key={field}>
                {field.startsWith('code.') || field === '_form' ? (
                  message
                ) : (
                  <a href={`#f-${field}`} onClick={(event) => { event.preventDefault(); document.getElementById(`f-${field}`)?.focus(); }}>{message}</a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <section className="studioform__card" aria-labelledby="details-heading">
        <h2 id="details-heading" className="studioform__heading">Details</h2>

        <div className="studioform__grid">
          <Field id="f-name" label="Component name" error={errors.name} counter={<span className="studioform__counter">{draft.name.trim().length}/{LIMITS.name}</span>}>
            <input {...fieldProps('f-name', 'name')} value={draft.name} onChange={(e) => onName(e.target.value)} autoComplete="off" placeholder="Glass card" required />
          </Field>

          <Field id="f-slug" label="Slug" error={errors.slug} hint={`Public URL: /components/${draft.slug || 'your-slug'}`}>
            <input {...fieldProps('f-slug', 'slug')} value={draft.slug} onChange={(e) => onSlug(e.target.value)} autoComplete="off" spellCheck={false} placeholder="glass-card" required />
          </Field>
        </div>

        <Field
          id="f-description"
          label="Description"
          error={errors.description}
          counter={<span className={cx('studioform__counter', errors.description && 'is-error')}>{descLength}/{LIMITS.descriptionMax}</span>}
        >
          <textarea {...fieldProps('f-description', 'description')} rows={3} value={draft.description} onChange={(e) => update({ description: e.target.value })} placeholder="A translucent card with a blurred backdrop and a soft border." required />
        </Field>

        <div className="studioform__grid studioform__grid--3">
          <Field id="f-category" label="Category" error={errors.category}>
            <select {...fieldProps('f-category', 'category')} className="select" value={draft.category} onChange={(e) => update({ category: e.target.value })} required>
              <option value="">Choose a category…</option>
              {CATEGORY_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>

          <Field id="f-license" label="License" error={errors.license}>
            <select {...fieldProps('f-license', 'license')} className="select" value={draft.license} onChange={(e) => update({ license: e.target.value })}>
              {LICENSES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>

          <Field id="f-previewType" label="Preview type" error={errors.previewType} hint={PREVIEW_TYPE_HELP[draft.previewType]}>
            <select {...fieldProps('f-previewType', 'previewType')} className="select" value={draft.previewType} onChange={(e) => update({ previewType: e.target.value })}>
              {PREVIEW_TYPES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
        </div>

        <fieldset className="studioform__frameworks" aria-describedby={errors.frameworks ? 'f-frameworks-error' : undefined}>
          <legend className="field__label">Supported frameworks</legend>
          <div className="studioform__checks">
            {FRAMEWORKS.map((framework) => (
              <label key={framework.name} className="studioform__check">
                <input
                  type="checkbox"
                  id={framework.name === 'HTML' ? 'f-frameworks' : undefined}
                  checked={draft.frameworks.includes(framework.name)}
                  onChange={() => { toggleFramework(framework.name); touch('frameworks'); }}
                />
                {framework.name}
              </label>
            ))}
          </div>
          {errors.frameworks && <p className="field__error" id="f-frameworks-error">{errors.frameworks}</p>}
        </fieldset>

        <Field id="f-tags" label="Tags" error={errors.tags} hint="Separate tags with commas, e.g. glass, modern, dark-mode.">
          <input {...fieldProps('f-tags', 'tags')} value={draft.tags} onChange={(e) => update({ tags: e.target.value })} autoComplete="off" placeholder="glass, modern" />
          {tags.length > 0 && (
            <ul className="studioform__tags" aria-label="Parsed tags">
              {tags.map((tag) => <li key={tag} className="badge badge--accent">{tag}</li>)}
            </ul>
          )}
        </Field>
      </section>

      <div className="studioform__work">
        <section className="studioform__card" aria-labelledby="code-heading">
          <h2 id="code-heading" className="studioform__heading">Code</h2>
          <CodeEditor value={draft.code} onChange={onCode} selected={draft.frameworks} errors={errors} />
        </section>

        <div className="studioform__side">
          <LivePreview code={draft.code} previewType={draft.previewType} title={draft.name || 'Component'} />
        </div>
      </div>

      <div className="studioform__footer">
        <p className="studioform__status" role="status">{dirty ? 'Unsaved changes' : saved ? 'Saved' : ''}</p>
        <button type="button" className="btn btn--secondary" onClick={cancel}>Cancel</button>
        <button type="submit" className="btn btn--primary" disabled={saving} aria-busy={saving || undefined}>
          {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Save component'}
        </button>
      </div>
    </form>
  );
}
