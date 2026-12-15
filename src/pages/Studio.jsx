import { useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import Icon from '../components/common/Icon';
import StateMessage from '../components/common/StateMessage';
import Breadcrumbs from '../components/layout/Breadcrumbs';
import ComponentManager from '../components/studio/ComponentManager';
import ComponentForm from '../components/studio/ComponentForm';
import DeleteConfirmation from '../components/studio/DeleteConfirmation';
import { ImportComponents, ExportComponents } from '../components/studio/ImportExport';
import ComponentPreview from '../components/preview/ComponentPreview';
import FrameworkTabs from '../components/code/FrameworkTabs';
import CodeViewer from '../components/code/CodeViewer';
import FavoriteButton from '../components/cards/FavoriteButton';
import NotFound from './NotFound';
import { useToast } from '../context/ToastContext';
import { useLocalComponents } from '../hooks/useLocalComponents';
import { deleteLocalComponent, localStore, saveLocalComponent } from '../services/localComponentService';
import { draftFromComponent, emptyDraft } from '../utils/componentValidator';
import { downloadJson, serializeExport } from '../utils/componentExporter';
import './Studio.css';

const SECTIONS = [
  { to: '/studio', label: 'My Components', end: true },
  { to: '/studio/new', label: 'Create Component' },
  { to: '/studio/import', label: 'Import Components' },
  { to: '/studio/export', label: 'Export Components' },
];

function StudioShell({ title, description, children, crumbs = [] }) {
  return (
    <div className="container studio">
      <Seo title={`${title} · Studio`} noindex path="/studio" />
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Studio', to: crumbs.length ? '/studio' : undefined }, ...crumbs]} />
      <header className="studio__header">
        <h1 className="studio__title">{title}</h1>
        {description && <p className="studio__lead">{description}</p>}
      </header>
      <nav className="studio__nav" aria-label="Studio sections">
        {SECTIONS.map((section) => (
          <NavLink key={section.to} to={section.to} end={section.end} className={({ isActive }) => 'studio__tab' + (isActive ? ' is-active' : '')}>
            {section.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </div>
  );
}

function ManagerPage() {
  const count = useLocalComponents().length;
  return (
    <StudioShell title="My Components" description={`Your local component library${count ? ` (${count})` : ''}. Saved in this browser only.`}>
      <ComponentManager />
    </StudioShell>
  );
}

function CreatePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [initial] = useState(emptyDraft);

  const onSave = async (draft) => {
    const result = await saveLocalComponent(draft);
    if (result.ok) {
      toast.show(`Saved “${result.component.name}”. It now appears in Explore.`, { type: 'success' });
      if (!result.persisted) toast.show('Browser storage is unavailable, so this component will be lost when you close the tab. Export it to keep it.', { type: 'error', duration: 7000 });
      navigate('/studio');
    }
    return result;
  };

  return (
    <StudioShell title="Create Component" description="Describe the component, write its code and watch it render live." crumbs={[{ label: 'Create' }]}>
      <ComponentForm initial={initial} onSave={onSave} />
    </StudioShell>
  );
}

function EditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  useLocalComponents(); // re-render if the component changes or disappears
  const component = localStore.getById(id);

  if (!component) {
    return (
      <StudioShell title="Edit Component" crumbs={[{ label: 'Edit' }]}>
        <StateMessage icon="searchX" title="Component not found" description="It may have been deleted, or it lives in a different browser." actions={[{ label: 'My Components', to: '/studio', variant: 'primary' }]} />
      </StudioShell>
    );
  }

  const onSave = async (draft) => {
    const result = await saveLocalComponent(draft, { id });
    if (result.ok) {
      toast.show(`Saved changes to “${result.component.name}”.`, { type: 'success' });
      if (!result.persisted) toast.show('Browser storage is unavailable, so these changes will be lost when you close the tab.', { type: 'error', duration: 7000 });
      navigate('/studio');
    }
    return result;
  };

  return (
    <StudioShell title="Edit Component" description={`Editing “${component.name}”.`} crumbs={[{ label: 'Edit' }]}>
      <ComponentForm key={component.id} mode="edit" currentId={component.id} initial={draftFromComponent(component)} onSave={onSave} />
    </StudioShell>
  );
}

function PreviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  useLocalComponents();
  const component = localStore.getById(id);
  const [chosen, setChosen] = useState(null);
  const [confirming, setConfirming] = useState(false);

  if (!component) {
    return (
      <StudioShell title="Preview Component" crumbs={[{ label: 'Preview' }]}>
        <StateMessage icon="searchX" title="Component not found" description="It may have been deleted, or it lives in a different browser." actions={[{ label: 'My Components', to: '/studio', variant: 'primary' }]} />
      </StudioShell>
    );
  }

  const framework = component.frameworks.includes(chosen) ? chosen : component.frameworks[0];

  const exportOne = () => {
    const { filename, json } = serializeExport([component]);
    downloadJson(filename, json);
    toast.show(`Exported ${filename}`, { type: 'success' });
  };

  return (
    <StudioShell title="Preview Component" description={component.description} crumbs={[{ label: component.name }]}>
      <div className="studio__toolbar">
        <Link className="btn btn--secondary btn--sm" to={`/studio/${component.id}/edit`}><Icon name="edit" size={15} />Edit</Link>
        <Link className="btn btn--secondary btn--sm" to={`/components/${component.slug}`}><Icon name="eye" size={15} />Open public page</Link>
        <button type="button" className="btn btn--secondary btn--sm" onClick={exportOne}><Icon name="download" size={15} />Export JSON</button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setConfirming(true)}><Icon name="trash" size={15} />Delete</button>
        <FavoriteButton id={component.id} name={component.name} labelled />
      </div>

      <FrameworkTabs frameworks={component.frameworks} value={framework} onChange={setChosen} panelId="studio-code-panel" idPrefix="studio" />
      <ComponentPreview component={component} framework={framework} />
      <CodeViewer component={component} framework={framework} panelId="studio-code-panel" labelledBy={`studio-tab-${framework}`} />

      {confirming && (
        <DeleteConfirmation
          component={component}
          onCancel={() => setConfirming(false)}
          onConfirm={(target) => {
            deleteLocalComponent(target.id);
            toast.show(`Deleted “${target.name}”.`, { type: 'success' });
            navigate('/studio');
          }}
        />
      )}
    </StudioShell>
  );
}

function ImportPage() {
  return (
    <StudioShell title="Import Components" description="Bring components in from a JSON file, after reviewing them." crumbs={[{ label: 'Import' }]}>
      <ImportComponents />
    </StudioShell>
  );
}

function ExportPage() {
  return (
    <StudioShell title="Export Components" description="Download your local components as JSON." crumbs={[{ label: 'Export' }]}>
      <ExportComponents />
    </StudioShell>
  );
}

/** Component Studio: an owner-operated, browser-local tool for creating and managing components. */
export default function Studio() {
  return (
    <Routes>
      <Route index element={<ManagerPage />} />
      <Route path="new" element={<CreatePage />} />
      <Route path="import" element={<ImportPage />} />
      <Route path="export" element={<ExportPage />} />
      <Route path=":id/edit" element={<EditPage />} />
      <Route path=":id/preview" element={<PreviewPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
