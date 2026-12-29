import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';

/** Shown when someone is signed in but their role does not allow the page. */
export default function Unauthorized() {
  return (
    <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
      <Seo title="No access" path="/unauthorized" noindex />
      <StateMessage
        icon="shieldAlert"
        tone="error"
        title="You do not have access to this page"
        description="Your account does not have the role this page needs. If you think this is a mistake, ask an administrator."
        actions={[
          { label: 'Go to your dashboard', to: '/dashboard', variant: 'primary' },
          { label: 'Back to home', to: '/' },
        ]}
      />
    </div>
  );
}
