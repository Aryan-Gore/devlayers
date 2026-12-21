import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import { describeSubmissionError, trackSubmission } from '../services/submissionService';
import { STATUS_LABELS } from '../services/moderationService';
import { formatDate } from '../utils/formatters';
import './Community.css';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_PATTERN = /^dlt_[A-Za-z0-9_-]{43}$/;

export default function SubmissionStatus() {
  const [params] = useSearchParams();
  const [id, setId] = useState(params.get('id') ?? '');
  const [token, setToken] = useState('');
  const [state, setState] = useState({ status: 'idle' }); // idle | loading | error | done
  const [formError, setFormError] = useState('');

  const lookup = async (event) => {
    event.preventDefault();
    const cleanId = id.trim();
    const cleanToken = token.trim();
    if (!ID_PATTERN.test(cleanId)) return setFormError('The submission id looks like 8f14e45f-ceea-4672-9a2e-0f3b7b1c2d3e.');
    if (!TOKEN_PATTERN.test(cleanToken)) return setFormError('The tracking token starts with "dlt_" and is 47 characters long.');
    setFormError('');
    setState({ status: 'loading' });
    try {
      setState({ status: 'done', ...(await trackSubmission(cleanId, cleanToken)) });
    } catch (error) {
      setState({ status: 'error', ...describeSubmissionError(error) });
    }
  };

  const { submission: status, history } = state;
  return (
    <div className="container community">
      <Seo title="Check a submission" path="/submissions/status" noindex />
      <header className="community__head">
        <h1 className="community__title">Check a submission</h1>
        <p className="community__lead">Enter the submission id and the tracking token you received. Anyone with both can see this status, so don’t share the token.</p>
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
          <p><span className={`status status--${status.status}`}>{STATUS_LABELS[status.status] ?? status.status}</span></p>
          <dl className="community__dl">
            <dt>Submitted</dt><dd>{formatDate(status.submittedAt)}</dd>
            {status.reviewedAt && <><dt>Reviewed</dt><dd>{formatDate(status.reviewedAt)}</dd></>}
            {status.publishedAt && <><dt>Published</dt><dd>{formatDate(status.publishedAt)}</dd></>}
            <dt>Token valid until</dt><dd>{formatDate(status.trackingExpiresAt)}</dd>
          </dl>
          {status.status === 'REJECTED' && status.rejectionReason && (
            <p className="community__notice" role="note"><strong>Feedback from the moderator:</strong> {status.rejectionReason}</p>
          )}
          {status.status === 'PUBLISHED' && status.publishedSlug && (
            <p><Link to={`/components/${status.publishedSlug}`}>View the published component</Link></p>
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
