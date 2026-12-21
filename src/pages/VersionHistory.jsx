import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import CodeViewer from '../components/code/CodeViewer';
import useAsync from '../hooks/useAsync';
import { getVersion, getVersions, versionsAvailable } from '../services/versionService';
import { FRAMEWORKS } from '../data/frameworks';
import { formatDate } from '../utils/formatters';
import './Community.css';

export default function VersionHistory() {
  const { slug } = useParams();
  const [selected, setSelected] = useState(null);
  const [framework, setFramework] = useState('HTML');
  const list = useAsync(() => (versionsAvailable() ? getVersions(slug) : Promise.resolve(null)), [slug]);
  const detail = useAsync(() => (selected ? getVersion(slug, selected) : Promise.resolve(null)), [slug, selected]);

  const back = <p><Link to={`/components/${slug}`}>← Back to {slug}</Link></p>;
  if (!versionsAvailable()) {
    return <div className="container community">{back}<StateMessage icon="alert" title="Version history needs the API" description="Set VITE_API_BASE_URL to the DevLayers backend to see published versions." /></div>;
  }
  if (list.status === 'error') {
    return (
      <div className="container community">{back}
        <StateMessage icon="alert" tone="error" title={list.error?.status === 404 ? 'Component not found' : 'Could not load the version history'}
          description={list.error?.status === 404 ? 'Only published components have a version history.' : list.error?.message}
          actions={list.error?.status === 404 ? [] : [{ label: 'Try again', onClick: list.retry, variant: 'primary' }]} />
      </div>
    );
  }
  if (!list.data) return <div className="container community"><p role="status">Loading versions…</p></div>;

  const code = detail.data?.code;
  const available = FRAMEWORKS.filter((f) => (code?.[f.codeKey] ?? '').trim() !== '');
  const shownFramework = available.find((f) => f.name === framework) ? framework : available[0]?.name;

  return (
    <div className="container community">
      <Seo title={`${slug} versions`} path={`/components/${slug}/versions`} />
      {back}
      <header className="community__head">
        <h1 className="community__title">Version history</h1>
        <p className="community__lead">Every published version keeps its own code. Newer versions never replace older ones.</p>
      </header>
      <section className="community__card" aria-labelledby="vl-h">
        <h2 id="vl-h">Versions</h2>
        <ol className="community__timeline">
          {list.data.map((v) => (
            <li key={v.version}>
              <strong>v{v.version}</strong> {v.current && <span className="badge badge--accent">current</span>} · {formatDate(v.createdAt)}
              <div>{v.description}</div>
              <button type="button" className="btn btn--secondary btn--sm" aria-pressed={selected === v.version} onClick={() => setSelected(selected === v.version ? null : v.version)}>
                {selected === v.version ? 'Hide code' : `View code for v${v.version}`}
              </button>
            </li>
          ))}
        </ol>
      </section>
      {selected && (
        <section className="community__card" aria-labelledby="vc-h">
          <h2 id="vc-h">Code of v{selected}</h2>
          {detail.status === 'error' && <p className="community__error" role="alert">Could not load this version.</p>}
          {detail.isInitialLoading && <p role="status">Loading…</p>}
          {code && (
            <>
              <div className="mod__tabs-code" role="tablist" aria-label="Framework">
                {available.map((f) => (
                  <button key={f.name} role="tab" id={`vt-${f.name}`} aria-selected={shownFramework === f.name} aria-controls="ver-code" type="button" className="btn btn--secondary btn--sm" onClick={() => setFramework(f.name)}>{f.name}</button>
                ))}
              </div>
              {shownFramework && <CodeViewer component={{ code }} framework={shownFramework} panelId="ver-code" labelledBy={`vt-${shownFramework}`} />}
            </>
          )}
        </section>
      )}
    </div>
  );
}
