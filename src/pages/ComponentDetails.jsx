import { useEffect, useMemo } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import Icon from '../components/common/Icon';
import StateMessage from '../components/common/StateMessage';
import Breadcrumbs from '../components/layout/Breadcrumbs';
import FavoriteButton from '../components/cards/FavoriteButton';
import ComponentGrid from '../components/cards/ComponentGrid';
import ComponentPreview from '../components/preview/ComponentPreview';
import FrameworkTabs from '../components/code/FrameworkTabs';
import CodeViewer from '../components/code/CodeViewer';
import NotFound from './NotFound';
import useAsync from '../hooks/useAsync';
import { useLocalVersion } from '../hooks/useLocalComponents';
import { getComponentBySlug, getRelatedComponents } from '../services/componentService';
import { canonicalFramework } from '../data/frameworks';
import { exploreHref } from '../utils/queryParams';
import { formatDate, titleCase } from '../utils/formatters';
import './ComponentDetails.css';

const PANEL_ID = 'code-panel';
const TAB_PREFIX = 'detail';

/** Only ever link back to an Explore URL we created ourselves; anything else falls back to /explore. */
function safeBackTarget(state) {
  const from = state?.from;
  return typeof from === 'string' && /^\/explore(\?|$)/.test(from) ? from : '/explore';
}

function DetailsSkeleton() {
  return (
    <div className="container details" aria-busy="true" aria-label="Loading component">
      <div className="skeleton details__skel-line" style={{ width: 220 }} />
      <div className="skeleton details__skel-line details__skel-title" />
      <div className="skeleton details__skel-line" style={{ width: '60%' }} />
      <div className="skeleton details__skel-preview" />
    </div>
  );
}

export default function ComponentDetails() {
  const { slug } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const localVersion = useLocalVersion();
  const entry = useAsync(async () => ({ slug, component: await getComponentBySlug(slug) }), [slug, localVersion]);
  const related = useAsync(() => getRelatedComponents(slug, 3), [slug, localVersion]);

  const settled = entry.data?.slug === slug; // ignore the previous component while a new slug loads
  const component = settled ? entry.data.component : null;

  // ---- Framework: ?framework= is validated against what this component really has --------------
  const requested = canonicalFramework(searchParams.get('framework'));
  const framework = component ? (component.frameworks.includes(requested) ? requested : component.frameworks[0]) : null;
  const rawParam = searchParams.get('framework');

  useEffect(() => {
    if (!component || rawParam === null || rawParam === framework) return;
    // Unknown / unavailable framework in the URL: drop it (no extra history entry).
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      next.delete('framework');
      return next;
    }, { replace: true });
  }, [component, rawParam, framework, setSearchParams]);

  const selectFramework = (name) => {
    setSearchParams((params) => {
      const next = new URLSearchParams(params);
      next.set('framework', name);
      return next;
    }, { replace: true });
  };

  const backTo = useMemo(() => safeBackTarget(location.state), [location.state]);

  if (entry.status === 'error') {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage
          icon="alert"
          tone="error"
          headingLevel={1}
          title="We couldn’t load this component"
          description="Something went wrong while loading it. Check your connection and try again."
          actions={[
            { label: 'Try again', onClick: entry.retry, variant: 'primary', icon: 'refresh' },
            { label: 'Back to Explore', to: backTo, variant: 'secondary' },
          ]}
        />
      </div>
    );
  }

  if (!settled) return <DetailsSkeleton />;

  if (!component) {
    return (
      <NotFound
        title="Component not found"
        description="We couldn’t find a component with that address. It may have been renamed or removed."
        actions={[
          { label: 'Back to Explore', to: '/explore', variant: 'primary', icon: 'search' },
          { label: 'Go to homepage', to: '/', variant: 'secondary', icon: 'home' },
        ]}
      />
    );
  }

  return (
    <article className="container details">
      <Seo title={component.name} description={component.description} path={`/components/${component.slug}`} type="article" noindex={component.source === 'local'} />

      <div className="details__top">
        <Breadcrumbs
          items={[
            { label: 'Home', to: '/' },
            { label: 'Explore', to: '/explore' },
            { label: component.category, to: exploreHref({ category: component.category }) },
            { label: component.name },
          ]}
        />
        <Link to={backTo} className="details__back">
          <Icon name="arrowLeft" size={16} />
          Back to Explore
        </Link>
      </div>

      <header className="details__header">
        <div>
          <p className="details__category">
            {component.category}
            {component.source === 'local' && <span className="badge badge--local">Local · stored in this browser</span>}
          </p>
          <h1 className="details__title">{component.name}</h1>
          <p className="details__desc">{component.description}</p>
        </div>
        <FavoriteButton id={component.id} name={component.name} labelled />
      </header>

      <div className="details__layout">
        <div className="details__main">
          <section className="details__section" aria-labelledby="impl-heading">
            <h2 id="impl-heading" className="details__heading">Implementation</h2>
            <FrameworkTabs
              frameworks={component.frameworks}
              value={framework}
              onChange={selectFramework}
              panelId={PANEL_ID}
              idPrefix={TAB_PREFIX}
            />
          </section>

          <ComponentPreview component={component} framework={framework} />

          <CodeViewer
            component={component}
            framework={framework}
            panelId={PANEL_ID}
            labelledBy={`${TAB_PREFIX}-tab-${framework}`}
          />
        </div>

        <aside className="details__aside" aria-label="Component information">
          <dl className="details__meta">
            <div><dt>Category</dt><dd><Link to={exploreHref({ category: component.category })}>{component.category}</Link></dd></div>
            <div><dt>Author</dt><dd>{component.author}</dd></div>
            <div><dt>License</dt><dd>{component.license}</dd></div>
            {component.version && <div><dt>Version</dt><dd>v{component.version} · <Link to={`/components/${component.slug}/versions`}>Version history</Link></dd></div>}
            <div><dt>Added</dt><dd><time dateTime={component.createdAt}>{formatDate(component.createdAt)}</time></dd></div>
            <div>
              <dt>Frameworks</dt>
              <dd>
                <ul className="details__badges">
                  {component.frameworks.map((name) => <li key={name} className="badge">{name}</li>)}
                </ul>
              </dd>
            </div>
          </dl>

          <div className="details__tags">
            <h2 className="details__heading details__heading--sm">Tags</h2>
            <ul className="details__badges">
              {component.tags.map((tag) => (
                <li key={tag}>
                  <Link className="badge badge--accent" to={exploreHref({ tags: [tag] })}>{titleCase(tag)}</Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {related.data && related.data.length > 0 && (
        <section className="details__related" aria-labelledby="related-heading">
          <h2 id="related-heading" className="details__heading">Related components</h2>
          <ComponentGrid components={related.data} linkState={location.state} label="Related components" />
        </section>
      )}
    </article>
  );
}
