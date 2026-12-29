import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import StatusBadge from '../../components/account/StatusBadge';
import StateMessage from '../../components/common/StateMessage';
import { FormMessage } from '../../components/auth/AuthCard';
import useAsync from '../../hooks/useAsync';
import { useToast } from '../../context/ToastContext';
import { getMySubmission, getMySubmissionHistory, describeSubmissionError, resubmitSubmission } from '../../services/submissionService';
import { STATUS_LABELS } from '../../services/moderationService';
import { formatDate, formatDateTime } from '../../utils/formatters';
import ErrorState from '../../components/account/ErrorState';

const CODE_LABELS = { html: 'HTML', css: 'CSS', javascript: 'JavaScript', react: 'React' };

export default function SubmissionDetail() {
  const { id } = useParams();
  const toast = useToast();
  const state = useAsync(async () => {
    const [submission, history] = await Promise.all([getMySubmission(id), getMySubmissionHistory(id)]);
    return { submission, history };
  }, [id]);
  const [action, setAction] = useState({ busy: false, error: '' });

  if (state.isInitialLoading) return <div className="skeleton" style={{ height: 260 }} aria-busy="true" aria-label="Loading submission" />;
  if (state.status === 'error') {
    if (state.error?.status === 404) {
      return (
        <StateMessage icon="searchX" title="Submission not found" description="It does not exist, or it belongs to another account."
          actions={[{ label: 'Back to my submissions', to: '/dashboard/submissions', variant: 'primary' }]} />
      );
    }
    return <ErrorState error={state.error} retry={state.retry} title="We could not load this submission" />;
  }

  const { submission, history } = state.data;
  const feedback = submission.feedback || submission.rejectionReason;
  const codeEntries = Object.entries(submission.code ?? {}).filter(([, text]) => typeof text === 'string' && text.trim() !== '');

  const resubmit = async () => {
    setAction({ busy: true, error: '' });
    try {
      await resubmitSubmission(submission.id);
      toast.show('Sent back for review.', { type: 'success' });
      setAction({ busy: false, error: '' });
      state.retry();
    } catch (error) {
      setAction({ busy: false, error: describeSubmissionError(error).message });
    }
  };

  return (
    <article aria-labelledby="sub-h">
      <p><Link to="/dashboard/submissions">← My submissions</Link></p>
      <div className="panel__head">
        <h2 id="sub-h" className="panel__title">{submission.name}</h2>
        <StatusBadge status={submission.status} />
      </div>

      {feedback && (submission.status === 'CHANGES_REQUESTED' || submission.status === 'REJECTED') && (
        <section className="feedback" aria-labelledby="fb-h">
          <h3 id="fb-h" className="feedback__title">{submission.status === 'REJECTED' ? 'Why it was rejected' : 'What the moderator asked you to change'}</h3>
          <p>{feedback}</p>
        </section>
      )}

      <FormMessage>{action.error}</FormMessage>
      <div className="community__row" style={{ marginBottom: 'var(--space-5)' }}>
        {submission.canEdit && <Link className="btn btn--secondary" to={`/contribute?edit=${encodeURIComponent(submission.id)}`}>Edit submission</Link>}
        {submission.canResubmit && (
          <button type="button" className="btn btn--primary" onClick={resubmit} disabled={action.busy} aria-busy={action.busy || undefined}>
            {action.busy ? 'Sending…' : 'Resubmit for review'}
          </button>
        )}
        {submission.status === 'PUBLISHED' && submission.publishedSlug && <Link className="btn btn--primary" to={`/components/${submission.publishedSlug}`}>View published component</Link>}
      </div>

      <div className="splitview">
        <div>
          <section className="panel" aria-labelledby="sub-details">
            <h3 id="sub-details" className="panel__title">Details</h3>
            <p style={{ marginTop: 0 }}>{submission.description}</p>
            <dl className="kv">
              <dt>Slug</dt><dd><code>{submission.slug}</code></dd>
              <dt>Category</dt><dd>{submission.category}</dd>
              <dt>Frameworks</dt><dd>{(submission.frameworks ?? []).join(', ') || '—'}</dd>
              <dt>Tags</dt><dd>{(submission.tags ?? []).join(', ') || '—'}</dd>
              <dt>License</dt><dd>{submission.license}</dd>
              <dt>Author name shown</dt><dd>{submission.author}</dd>
              {submission.updatesSlug && <><dt>New version of</dt><dd><code>{submission.updatesSlug}</code> ({submission.versionBump} bump): {submission.versionDescription}</dd></>}
              <dt>Submitted</dt><dd>{formatDateTime(submission.submittedAt)}</dd>
              {submission.reviewedAt && <><dt>Reviewed</dt><dd>{formatDateTime(submission.reviewedAt)}</dd></>}
              {submission.publishedAt && <><dt>Published</dt><dd>{formatDateTime(submission.publishedAt)}</dd></>}
            </dl>
          </section>

          {codeEntries.length > 0 && (
            <section className="panel" aria-labelledby="sub-code">
              <h3 id="sub-code" className="panel__title">Submitted code</h3>
              {codeEntries.map(([key, text]) => (
                <details key={key}>
                  <summary>{CODE_LABELS[key] ?? key}</summary>
                  <pre className="codebox" tabIndex={0}>{text}</pre>
                </details>
              ))}
            </section>
          )}
        </div>

        <section className="panel" aria-labelledby="sub-history">
          <h3 id="sub-history" className="panel__title">History</h3>
          {history.length === 0 && <p className="panel__note">Nothing has happened yet.</p>}
          <ol className="history">
            {history.map((entry, index) => (
              <li key={`${entry.changedAt}-${index}`} className="history__item">
                <strong>{STATUS_LABELS[entry.newStatus] ?? entry.newStatus}</strong>
                <span className="history__meta"> · {formatDate(entry.changedAt)}</span>
                {entry.feedback && <p className="history__note">{entry.feedback}</p>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
}
