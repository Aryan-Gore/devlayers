import { Link, useLocation } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import StatusBadge from '../components/account/StatusBadge';
import { formatDateTime } from '../utils/formatters';
import './Community.css';

/**
 * Shown right after a submission is accepted. The submission belongs to your account, so there is no token to save:
 * you follow it from your dashboard. The details come from the router state, so a reload shows the "nothing here" page.
 */
export default function SubmissionConfirmation() {
  const submission = useLocation().state?.submission;

  if (!submission?.id) {
    return (
      <div className="container community">
        <Seo title="Submission" path="/submissions/confirmation" noindex />
        <StateMessage icon="inbox" title="There is no new submission to show here"
          description="Your submissions and their status are always available from your dashboard."
          actions={[{ label: 'My submissions', to: '/dashboard/submissions', variant: 'primary' }, { label: 'Contribute a component', to: '/contribute' }]} />
      </div>
    );
  }

  return (
    <div className="container community">
      <Seo title="Submission received" path="/submissions/confirmation" noindex />
      <header className="community__head">
        <h1 className="community__title">Submission received</h1>
        <p className="community__lead">
          “{submission.slug}” is waiting for review. It is private and will not appear in the catalog unless a moderator approves and
          publishes it. We will show any feedback on your dashboard.
        </p>
      </header>

      <section className="community__card" aria-labelledby="receipt-h">
        <h2 id="receipt-h">Your submission</h2>
        <dl className="community__dl">
          <dt>Reference</dt><dd><code>{submission.id}</code></dd>
          <dt>Status</dt><dd><StatusBadge status={submission.status} /></dd>
          <dt>Submitted</dt><dd>{formatDateTime(submission.submittedAt)}</dd>
        </dl>
        <div className="community__actions">
          <Link className="btn btn--secondary" to="/contribute">Submit another</Link>
          <Link className="btn btn--primary" to={`/dashboard/submissions/${encodeURIComponent(submission.id)}`}>Follow this submission</Link>
        </div>
      </section>
    </div>
  );
}
