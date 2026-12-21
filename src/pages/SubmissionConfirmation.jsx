import { Link, useLocation } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import CopyButton from '../components/code/CopyButton';
import { downloadJson } from '../utils/componentExporter';
import { formatDate } from '../utils/formatters';
import './Community.css';

/** Shows the tracking token ONCE. It lives only in router state (memory): a reload loses it. */
export default function SubmissionConfirmation() {
  const submission = useLocation().state?.submission;

  if (!submission?.trackingToken) {
    return (
      <div className="container community">
        <Seo title="Submission" path="/submissions/confirmation" noindex />
        <StateMessage icon="inbox" title="There is no submission to show here"
          description="The tracking token is only displayed right after you submit and cannot be shown again. If you saved it, you can check your submission with its id and token."
          actions={[{ label: 'Check a submission', to: '/submissions/status', variant: 'primary' }, { label: 'Contribute a component', to: '/contribute' }]} />
      </div>
    );
  }

  const receipt = () => downloadJson(`devlayers-receipt-${submission.slug}.json`,
    JSON.stringify({ submissionId: submission.id, trackingToken: submission.trackingToken, slug: submission.slug, expires: submission.trackingExpiresAt }, null, 2) + '\n');

  return (
    <div className="container community">
      <Seo title="Submission received" path="/submissions/confirmation" noindex />
      <header className="community__head">
        <h1 className="community__title">Submission received</h1>
        <p className="community__lead">“{submission.slug}” is waiting for review. It is private and will not appear in the catalog unless a moderator approves and publishes it.</p>
      </header>

      <section className="community__card" aria-labelledby="token-h">
        <h2 id="token-h">Your tracking token</h2>
        <p className="community__notice community__notice--warn" role="alert">
          Save this token now. It is shown only once and we cannot recover it. Anyone who has it and the submission id can see this
          submission’s status, so keep it private.
        </p>
        <dl className="community__dl">
          <dt>Submission id</dt><dd><code>{submission.id}</code></dd>
          <dt>Tracking token</dt><dd><div className="community__token" data-testid="tracking-token">{submission.trackingToken}</div></dd>
          <dt>Token valid until</dt><dd><time dateTime={submission.trackingExpiresAt}>{formatDate(submission.trackingExpiresAt)}</time></dd>
        </dl>
        <div className="community__actions">
          <CopyButton text={submission.trackingToken} label="Copy token" />
          <button type="button" className="btn btn--secondary" onClick={receipt}>Download receipt</button>
          <Link className="btn btn--primary" to={`/submissions/status?id=${encodeURIComponent(submission.id)}`}>Track this submission</Link>
        </div>
      </section>
    </div>
  );
}
