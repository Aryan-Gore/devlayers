import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StatusBadge from '../components/account/StatusBadge';
import useAuth from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { claimLegacySubmission, describeSubmissionError, trackSubmission } from '../services/submissionService';
import { STATUS_LABELS } from '../services/moderationService';
import { formatDate } from '../utils/formatters';
import './Community.css';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^dlt_[A-Za-z0-9_-]{43}$/;

/**
 * Looks up a submission that was made BEFORE accounts existed, using the id and tracking token it was given then.
 * Newer submissions are always linked to an account and live on the dashboard. Someone who is signed in and holds
 * the token can claim an old submission, which links it to their account (and retires the token).
 */
export default function SubmissionStatus() {
  const [params] = useSearchParams();
  const { isAuthenticated, apiAvailable } = useAuth();
  const toast = useToast();
  const [id, setId] = useState(params.get('id') ?? '');
  const [token, setToken] = useState('');
  const [state, setState] = useState({ status: 'idle' }); // idle | loading | error | done
  const [formError, setFormError] = useState('');
  const [claim, setClaim] = useState({ busy: false, done: false, error: '' });

  const lookup = async (event) => {
    event.preventDefault();
    const cleanId = id.trim();
    const cleanToken = token.trim();
    if (!ID_PATTERN.test(cleanId)) return setFormError('The submission id looks like 8f14e45f-ceea-4672-9a2e-0f3b7b1c2d3e.');
    if (!TOKEN_PATTERN.test(cleanToken)) return setFormError('The tracking token starts with "dlt_" and is 47 characters long.');
    setFormError('');
    setClaim({ busy: false, done: false, error: '' });
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', ...(await trackSubmission(cleanId, cleanToken)) });
    } catch (error) {
      setState({ status: 'error', ...describeSubmissionError(error) });
    }
  };

  const claimIt = async () => {
    setClaim({ busy: true, done: false, error: '' });
    try {
      await claimLegacySubmission(id.trim(), token.trim());
      setToken(''); // the token no longer works and is not needed any more
      setClaim({ busy: false, done: true, error: '' });
      toast.show('The submission is now linked to your account.', { type: 'success' });
    } catch (error) {
      setClaim({ busy: false, done: false, error: describeSubmissionError(error).message });
    }
  };

  const { submission: status, history } = state;
  return (
    <div className="container community">
      <Seo title="Find an older submission" path="/submissions/status" noindex />
      <header className="community__head">
        <h1 className="community__title">Find an older submission</h1>
        <p className="community__lead">
          Submissions made before accounts existed were tracked with a token. Enter the submission id and token you received to see
          its status. New submissions are on your <Link to="/dashboard/submissions">dashboard</Link>.
        </p>
      </header>

      <form className="community__card" onSubmit={lookup} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="s-id">Submission id</label>
          <input id="s-id" className="input" value={id} onChange={(e) => setId(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="s-token">Tracking token</label>
          <input id="s-token" className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} />
        </div>
        {formError && <p className="community__error" role="alert">{formError}</p>}
        <div className="community__actions">
          <button type="submit" className="btn btn--primary" disabled={state.status === 'loading'} aria-busy={state.status === 'loading' || undefined}>
            {state.status === 'loading' ? 'Checking…' : 'Check status'}
          </button>
        </div>
      </form>

      {state.status === 'error' && <p className="community__error" role="alert">{state.message}</p>}

      {state.status === 'done' && (
        <section className="community__card" aria-live="polite" aria-labelledby="result-h">
          <h2 id="result-h">{status.name}</h2>
          <p><StatusBadge status={status.status} /></p>
          <dl className="community__dl">
            <dt>Submitted</dt><dd>{formatDate(status.submittedAt)}</dd>
            {status.reviewedAt && <><dt>Reviewed</dt><dd>{formatDate(status.reviewedAt)}</dd></>}
            {status.publishedAt && <><dt>Published</dt><dd>{formatDate(status.publishedAt)}</dd></>}
            {status.trackingExpiresAt && <><dt>Token valid until</dt><dd>{formatDate(status.trackingExpiresAt)}</dd></>}
          </dl>
          {(status.feedback || status.rejectionReason) && (status.status === 'REJECTED' || status.status === 'CHANGES_REQUESTED') && (
            <p className="community__notice" role="note"><strong>Feedback from the moderator:</strong> {status.feedback || status.rejectionReason}</p>
          )}
          {status.status === 'PUBLISHED' && status.publishedSlug && (
            <p><Link to={`/components/${status.publishedSlug}`}>View the published component</Link></p>
          )}

          {status.legacy && apiAvailable && (
            <div className="community__notice" aria-live="polite">
              {claim.done ? (
                <p style={{ margin: 0 }}>
                  This submission is now linked to your account. <Link to={`/dashboard/submissions/${encodeURIComponent(id.trim())}`}>Open it on your dashboard</Link>.
                </p>
              ) : isAuthenticated ? (
                <>
                  <p style={{ marginTop: 0 }}>
                    This submission is not linked to an account. If it is yours, link it to the account you are signed in with so you can
                    follow and edit it. The tracking token stops working afterwards.
                  </p>
                  {claim.error && <p className="community__error" role="alert">{claim.error}</p>}
                  <button type="button" className="btn btn--primary btn--sm" onClick={claimIt} disabled={claim.busy} aria-busy={claim.busy || undefined}>
                    {claim.busy ? 'Linking…' : 'Link it to my account'}
                  </button>
                </>
              ) : (
                <p style={{ margin: 0 }}>
                  This submission is not linked to an account. <Link to="/login" state={{ from: { pathname: '/submissions/status', search: `?id=${encodeURIComponent(id.trim())}` } }}>Log in</Link> to link it to yours.
                </p>
              )}
            </div>
          )}

          <h3>History</h3>
          <ol className="community__timeline">
            {history.map((entry, index) => (
              <li key={index}>
                <strong>{STATUS_LABELS[entry.newStatus] ?? entry.newStatus}</strong> · {formatDate(entry.changedAt)}
                {entry.feedback && <div>{entry.feedback}</div>}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
