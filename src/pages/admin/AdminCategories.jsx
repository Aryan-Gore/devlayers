import { useRef, useState } from 'react';
import { FormMessage } from '../../components/auth/AuthCard';
import TextField from '../../components/auth/TextField';
import ErrorState from '../../components/account/ErrorState';
import StateMessage from '../../components/common/StateMessage';
import { useToast } from '../../context/ToastContext';
import useAsync from '../../hooks/useAsync';
import { createCategory, deleteCategory, describeAdminError, listCategories, updateCategory } from '../../services/adminService';

const NAME_MAX = 40;
const DESCRIPTION_MAX = 200;

/** Name and description of one category. The slug is generated from the name when created and never changes. */
function CategoryForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ name: initial?.name ?? '', description: initial?.description ?? '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const errorRef = useRef(null);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = form.name.trim();
    if (name.length < 2 || name.length > NAME_MAX) {
      setProblem(`The name must be 2 to ${NAME_MAX} characters.`);
      return;
    }
    setProblem('');
    setBusy(true);
    setError('');
    try {
      await onSubmit({ name, description: form.description.trim() });
      if (!initial) setForm({ name: '', description: '' });
    } catch (caught) {
      setError(describeAdminError(caught));
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy(false);
    }
  };

  const idPrefix = initial ? `cat-${initial.id}` : 'cat-new';
  return (
    <form onSubmit={submit} noValidate className="auth__form">
      <FormMessage innerRef={errorRef}>{error}</FormMessage>
      <div className="formgrid">
        <TextField id={`${idPrefix}-name`} label="Name" value={form.name} onChange={(value) => setForm((f) => ({ ...f, name: value }))} error={problem} maxLength={NAME_MAX} autoComplete="off" />
        <TextField id={`${idPrefix}-description`} label="Description" value={form.description} onChange={(value) => setForm((f) => ({ ...f, description: value }))}
          maxLength={DESCRIPTION_MAX} required={false} optionalLabel autoComplete="off" />
      </div>
      <div className="form-actions form-actions--start">
        <button type="submit" className="btn btn--primary btn--sm" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Saving…' : submitLabel}</button>
        {onCancel && <button type="button" className="btn btn--secondary btn--sm" onClick={onCancel} disabled={busy}>Cancel</button>}
      </div>
    </form>
  );
}

export default function AdminCategories() {
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const list = useAsync(() => listCategories(), [version]);
  const [editing, setEditing] = useState(null); // category id
  const [rowError, setRowError] = useState({ id: null, message: '' });
  const [busyId, setBusyId] = useState(null);
  const refresh = () => setVersion((value) => value + 1);

  const create = async (values) => {
    await createCategory(values);
    toast.show(`Category “${values.name}” created.`, { type: 'success' });
    refresh();
  };

  const save = (category) => async (values) => {
    await updateCategory(category.id, { ...values, enabled: category.enabled });
    toast.show('Category saved.', { type: 'success' });
    setEditing(null);
    refresh();
  };

  const toggle = async (category) => {
    setBusyId(category.id);
    setRowError({ id: null, message: '' });
    try {
      await updateCategory(category.id, { name: category.name, description: category.description ?? '', enabled: !category.enabled });
      toast.show(category.enabled ? `“${category.name}” is disabled: it can no longer be chosen for new submissions.` : `“${category.name}” is enabled.`, { type: 'success' });
      refresh();
    } catch (caught) {
      setRowError({ id: category.id, message: describeAdminError(caught) });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (category) => {
    if (!window.confirm(`Delete the category “${category.name}”? This cannot be undone.`)) return;
    setBusyId(category.id);
    setRowError({ id: null, message: '' });
    try {
      await deleteCategory(category.id);
      toast.show(`Category “${category.name}” deleted.`, { type: 'success' });
      refresh();
    } catch (caught) {
      setRowError({ id: category.id, message: describeAdminError(caught) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <section className="panel" aria-labelledby="new-cat-h">
        <h2 id="new-cat-h" className="panel__title">New category</h2>
        <p className="panel__note">Categories group components in the catalog. A category that components or submissions use cannot be deleted: disable it instead.</p>
        <CategoryForm submitLabel="Create category" onSubmit={create} />
      </section>

      <section aria-labelledby="cats-h" style={{ marginTop: 'var(--space-6)' }}>
        <h2 id="cats-h" className="panel__title">All categories</h2>
        {list.isInitialLoading && <div className="skeleton" style={{ height: 240 }} aria-busy="true" aria-label="Loading categories" />}
        {list.status === 'error' && <ErrorState error={list.error} retry={list.retry} title="We could not load the categories" />}
        {list.data && list.data.length === 0 && <StateMessage icon="inbox" title="No categories" description="Create the first one above." headingLevel={3} />}
        {list.data && list.data.length > 0 && (
          <div className="dtable-wrap">
            <table className="dtable">
              <caption className="sr-only">Categories</caption>
              <thead><tr><th scope="col">Category</th><th scope="col">Components</th><th scope="col">Submissions</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {list.data.map((category) => {
                  const used = (category.components ?? 0) + (category.submissions ?? 0) > 0;
                  return (
                    <tr key={category.id}>
                      <td>
                        {editing === category.id ? (
                          <CategoryForm initial={category} submitLabel="Save" onSubmit={save(category)} onCancel={() => setEditing(null)} />
                        ) : (
                          <>
                            <span className="dtable__title">{category.name}</span>
                            <span className="dtable__sub">{category.slug}{category.description ? ` · ${category.description}` : ''}</span>
                          </>
                        )}
                        {rowError.id === category.id && <p className="community__error" role="alert">{rowError.message}</p>}
                      </td>
                      <td>{category.components}</td>
                      <td>{category.submissions}</td>
                      <td>{category.enabled ? 'Enabled' : <strong>Disabled</strong>}</td>
                      <td>
                        <div className="dtable__actions">
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setEditing(editing === category.id ? null : category.id)} aria-label={`Edit ${category.name}`}>Edit</button>
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => toggle(category)} disabled={busyId === category.id} aria-label={`${category.enabled ? 'Disable' : 'Enable'} ${category.name}`}>
                            {category.enabled ? 'Disable' : 'Enable'}
                          </button>
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => remove(category)} disabled={used || busyId === category.id}
                            aria-label={`Delete ${category.name}`} title={used ? 'In use: disable it instead' : undefined}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
