import AsyncSection from './AsyncSection';
import ComponentGrid, { ComponentGridSkeleton } from '../cards/ComponentGrid';
import useComponents from '../../hooks/useComponents';

/** Featured / Recently added: a short, fixed list of components loaded through the service layer. */
export default function ComponentSection({ id, eyebrow, title, description, action, query, subtle }) {
  const request = useComponents(query);

  return (
    <AsyncSection
      id={id}
      eyebrow={eyebrow}
      title={title}
      description={description}
      action={action}
      subtle={subtle}
      request={{ ...request, data: request.components }}
      skeleton={<ComponentGridSkeleton count={query.limit} />}
    >
      {(components) => <ComponentGrid components={components} label={title} />}
    </AsyncSection>
  );
}
