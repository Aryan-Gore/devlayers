import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DeleteConfirmation from './DeleteConfirmation';
import Icon from '../common/Icon';
import StateMessage from '../common/StateMessage';
import PreviewFrame from '../preview/PreviewFrame';
import { useToast } from '../../context/ToastContext';
import { useLocalComponents } from '../../hooks/useLocalComponents';
import { deleteLocalComponent, duplicateLocalComponent, localStore } from '../../services/localComponentService';
import { filterComponents, sortComponents } from '../../utils/componentFilters';
import { downloadJson, serializeExport } from '../../utils/componentExporter';
import { formatDate, pluralize } from '../../utils/formatters';
import './ComponentManager.css';

/** "My Components": search, filter, edit, preview, duplicate, export and delete the Studio components. */
export default function ComponentManager() {
  const components = useLocalComponents();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const categories = useMemo(() => [...new Set(components.map((component) => component.category))].sort(), [components]);
  const visible = useMemo(() => sortComponents(filterComponents(components, { search, category }), 'newest'), [components, search, category]);

  const { dropped, unreadable } = localStore.getLoadReport();
  const persistent = localStore.isPersistent();

  const duplicate = async (component) => {
    const result = await duplicateLocalComponent(component.id);
    if (result.ok) toast.show(`Duplicated as “${result.component.name}”.`, { type: 'success' });
    else toast.show(Object.values(result.errors)[0] ?? 'Could not duplicate the component.', { type: 'error' });
  };

  const exportOne = (component) => {
    const { filename, json } = serializeExport([component]);
    downloadJson(filename, json);
    toast.show(`Exported ${filename}`, { type: 'success' });
  };

  const confirmDelete = (component) => {
    const result = deleteLocalComponent(component.id);
    setPendingDelete(null);
    toast.show(result.ok ? `Deleted “${component.name}”.` : 'That component was already deleted.', { type: result.ok ? 'success' : 'info' });
  };

  return (
    <div className="manager">
      {!persistent && (
        <p className="manager__banner manager__banner--warn" role="alert">
          This browser is blocking or has filled its local storage, so changes will be lost when you close the tab. Export your components to keep them.
        </p>
      )}
      {(dropped > 0 || unreadable) && (
        <p className="manager__banner" role="status">
          {unreadable ? 'Stored components could not be read and were ignored.' : `${pluralize(dropped, 'stored component')} had invalid data and ${dropped === 1 ? 'was' : 'were'} ignored.`}
        </p>
      )}

      <p className="manager__intro">
        These components are stored <strong>only in this browser</strong> and appear in Explore with a “Local” badge. The built-in catalog is read-only.
      </p>

      {components.length === 0 ? (
        <StateMessage
          icon="studio"
          title="No local components yet"
          description="Create a component from scratch, or import a JSON file exported from Studio."
          actions={[
            { label: 'Create component', to: '/studio/new', variant: 'primary', icon: 'plus' },
            { label: 'Import JSON', to: '/studio/import', variant: 'secondary', icon: 'upload' },
          ]}
        />
      ) : (
        <>
          <div className="manager__toolbar">
            <p className="manager__count" role="status">{pluralize(visible.length === components.length ? components.length : visible.length, 'saved component')}{visible.length !== components.length ? ` of ${components.length}` : ''}</p>
            <div className="field manager__search">
              <label className="sr-only" htmlFor="manager-search">Search saved components</label>
              <input id="manager-search" type="search" className="input" placeholder="Search saved components…" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <div className="field">
              <label className="sr-only" htmlFor="manager-category">Filter by category</label>
              <select id="manager-category" className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
          </div>

          {visible.length === 0 ? (
            <StateMessage
              icon="searchX"
              title="No saved components match"
              description="Try a different search or category."
              actions={[{ label: 'Clear search', onClick: () => { setSearch(''); setCategory(''); }, variant: 'secondary', icon: 'refresh' }]}
            />
          ) : (
            <ul className="manager__list">
              {visible.map((component) => (
                <li key={component.id} className="manager__item">
                  <div className="manager__thumb">
                    <PreviewFrame code={component.code} title={component.name} previewType={component.previewType} />
                  </div>
                  <div className="manager__info">
                    <h2 className="manager__name">
                      {component.name} <span className="badge badge--local">Local</span>
                    </h2>
                    <p className="manager__meta">
                      {component.category} · <code>/components/{component.slug}</code> · {component.updatedAt ? `Updated ${formatDate(component.updatedAt.slice(0, 10))}` : `Created ${formatDate(component.createdAt)}`}
                    </p>
                    <ul className="manager__badges" aria-label="Frameworks">
                      {component.frameworks.map((name) => <li key={name} className="badge">{name}</li>)}
                    </ul>
                  </div>
                  <div className="manager__actions">
                    <Link className="btn btn--secondary btn--sm" to={`/studio/${component.id}/edit`} aria-label={`Edit ${component.name}`}><Icon name="edit" size={15} />Edit</Link>
                    <Link className="btn btn--secondary btn--sm" to={`/studio/${component.id}/preview`} aria-label={`Preview ${component.name}`}><Icon name="eye" size={15} />Preview</Link>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => duplicate(component)} aria-label={`Duplicate ${component.name}`}><Icon name="duplicate" size={15} />Duplicate</button>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => exportOne(component)} aria-label={`Export ${component.name}`}><Icon name="download" size={15} />Export</button>
                    <button type="button" className="btn btn--secondary btn--sm manager__delete" onClick={() => setPendingDelete(component)} aria-label={`Delete ${component.name}`}><Icon name="trash" size={15} />Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {pendingDelete && <DeleteConfirmation component={pendingDelete} onConfirm={confirmDelete} onCancel={() => setPendingDelete(null)} />}
    </div>
  );
}
