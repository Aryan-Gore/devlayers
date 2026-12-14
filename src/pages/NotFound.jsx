import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';

/** Shown for unknown URLs (/404 and *) and, via props, for unknown component slugs. */
export default function NotFound({
  title = 'Page not found',
  description = 'The page you’re looking for doesn’t exist or may have moved.',
  actions = [
    { label: 'Go to homepage', to: '/', variant: 'primary', icon: 'home' },
    { label: 'Explore components', to: '/explore', variant: 'secondary', icon: 'search' },
  ],
}) {
  return (
    <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
      <Seo title={title} noindex path="/404" />
      <StateMessage icon="searchX" headingLevel={1} title={title} description={description} actions={actions} />
    </div>
  );
}
