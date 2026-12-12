import { useParams } from 'react-router-dom';
import PhasePlaceholder from '../components/common/PhasePlaceholder';
import PreviewFrame from '../components/preview/PreviewFrame';
import NotFound from './NotFound';
import { getComponentById } from '../services/catalogService';

/**
 * Phase 3–5 builds the full details page (code viewer, viewports, customization,
 * docs, related components). For now the route is real and shows the live,
 * sandboxed preview so every card link already lands somewhere meaningful.
 */
export default function ComponentDetails() {
  const { id } = useParams();
  const component = getComponentById(id);

  if (!component) return <NotFound />;

  return (
    <PhasePlaceholder
      phase="Phase 3"
      title={component.name}
      description={`${component.category} · ${component.frameworks.join(', ')} · ${component.license} license. ${component.description}`}
    >
      <div className="phase__preview">
        <PreviewFrame code={component.code} title={component.name} variant="interactive" height={360} />
      </div>
    </PhasePlaceholder>
  );
}
