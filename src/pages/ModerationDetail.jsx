import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import StatusBadge from '../components/account/StatusBadge';
import CodeViewer from '../components/code/CodeViewer';
import LivePreview from '../components/studio/LivePreview';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { STATUS_LABELS, describeModerationError, getModerationDetail, moderate } from '../services/moderationService';
import { FRAMEWORKS } from '../data/frameworks';
import { isAdmin } from '../utils/routeGuards';
import { formatDate, formatDateTime } from '../utils/formatters';
import '../components/account/Account.css';
import './Community.css';

/**
 * What a moderator can do from each status, mirroring the server's workflow:
 *   PENDING -> start review -> UNDER_REVIEW -> approve | request changes | reject; APPROVED -> publish.
 * `input`: 'reason' is required (5 to 1000 characters) and shown to the contributor; 'note' is optional and internal.
 */
export const ACTIONS = {
  claim: { label: 'Start review', from: 'PENDING', primary: true, input: null, confirm: 'Start reviewing this submission? Other moderators will see that you hold it.' },
  approve: { label: 'Approve', from: 'UNDER_REVIEW', input: 'note', confirm: 'Approve this submission? It stays private until someone publishes it.' },
  'request-changes': { label: 'Request changes', from: 'UNDER_REVIEW', input: 'reason', confirm: 'Ask the contributor to change this submission? They will see your message and can edit and resubmit.' },
  reject: { label: 'Reject', from: 'UNDER_REVIEW', input: 'reason', confirm: 'Reject this submission? The contributor will see your reason. A rejection is final.' },
  publish: { label: 'Publish to the public catalog', from: 'APPROVED', primary: true, input: 'note', confirm: 'Publish this component? It becomes visible to everyone and gets a version in the history.' },
};

export const REASON_MIN = 5;

export default function ModerationDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const detail = useAsync(() => getModerationDetail(id), [id]);
  const [pending, setPending] = useState(null);     // the action waiting for confirmation
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [framework, setFramework] = useState('HTML');

  if (detail.status === 'error') {
    return (
      <div className="container area">
        <StateMessage icon="alert" tone="error" title="Could not load this submission" description={describeModerationError(detail.error)}
          actions={[{ label: 'Back to the queue', to: '/moderation' }, { label: 'Try again', onClick: detail.retry, variant: 'primary' }]} />
      </div>
    );
  }
  const d = detail.data;
  if (!d) return <div className="container area"><p role="status">Loading submission…</p></div>;

  const admin = isAdmin(user);
  const heldByOther = Boolean(d.claimedBy) && !d.claimedByMe && d.status === 'UNDER_REVIEW';
  const blockedReason = d.ownSubmission && !admin
    ? 'This is your own submission. Another moderator has to review it.'
    : heldByOther && !admin
      ? `${d.claimedBy} is reviewing this submission.`
      : '';
  const available = blockedReason ? [] : Object.entries(ACTIONS).filter(([, a]) => a.from === d.status);

  const action = pending ? ACTIONS[pending] : null;
  const reasonTooShort = action?.input === 'reason' && text.trim().length < REASON_MIN;

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const body = action.input === 'reason' ? { reason: text.trim() } : { note: text.trim() || undefined };
      await moderate(id, pending, body);
      toast.show(`${action.label} done.`, { type: 'success' });
      setPending(null);
      setText('');
    } catch (err) {
      setError(describeModerationError(err));
    } finally {
      setBusy(false);
      detail.retry(); // another moderator may have acted meanwhile: always show the current state
    }
  };

  const start = (name) => {
    setPending(name);
    setText('');
    setError('');
  };

  const frameworks = FRAMEWORKS.filter((f) => d.frameworks.includes(f.name));
  const selected = frameworks.find((f) => f.name === framework) ? framework : frameworks[0]?.name;

  return (
    <div className="container area">
      <Seo title={`Review ${d.name}`} path={`/moderation/submissions/${id}`} noindex />
      <p><Link to="/moderation">← Back to the queue</Link></p>
      <header className="area__head">
        <div>
          <h1 className="area__title">{d.name}</h1>
          <p className="community__row" style={{ marginTop: 'var(--space-2)' }}>
            <StatusBadge status={d.status} />
            <strong>{d.publiclyVisible ? 'Public: visible in the catalog' : 'Not public: only moderators can see this'}</strong>
            {d.publishedSlug && <Link to={`/components/${d.publishedSlug}`}>Open public page</Link>}
          </p>
        </div>
      </header>

      {d.validationProblems.length > 0 && (
        <section className="community__card" role="alert" aria-labelledby="vp-h">
          <h2 id="vp-h">Validation problems</h2>
          <ul className="mod__problems">{d.validationProblems.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      )}
      {d.warnings.length > 0 && <p className="community__notice community__notice--warn" role="status">{d.warnings.join(' ')}</p>}

      <div className="splitview">
        <div>
          <section className="community__card" aria-labelledby="meta-h">
            <h2 id="meta-h">Submission details</h2>
            <dl className="community__dl">
              <dt>Slug</dt><dd><code>{d.slug}</code></dd>
              <dt>Description</dt><dd>{d.description}</dd>
              <dt>Category</dt><dd>{d.category}</dd>
              <dt>Author display name</dt><dd>{d.author} <small>(a label, not verified)</small></dd>
              <dt>License</dt><dd>{d.license}</dd>
              <dt>Preview type</dt><dd>{d.previewType}</dd>
              <dt>Frameworks</dt><dd>{d.frameworks.join(', ')}</dd>
              <dt>Tags</dt><dd>{d.tags.join(', ')}</dd>
              <dt>Submitted</dt><dd>{formatDateTime(d.submittedAt)}</dd>
              {d.updatesSlug && <><dt>Update of</dt><dd><code>{d.updatesSlug}</code> ({d.versionBump} bump): {d.versionDescription}</dd></>}
              {d.claimedBy && <><dt>Reviewer</dt><dd>{d.claimedByMe ? 'You' : d.claimedBy}</dd></>}
              {d.rejectionReason && <><dt>Latest feedback to contributor</dt><dd>{d.rejectionReason}</dd></>}
            </dl>
          </section>

          <section className="community__card" aria-labelledby="prev-h">
            <h2 id="prev-h">Preview</h2>
            <LivePreview code={d.code} previewType={d.previewType} title={d.name} />
          </section>

          <section className="community__card" aria-labelledby="code-h">
            <h2 id="code-h">Code</h2>
            <div className="mod__tabs-code" role="tablist" aria-label="Framework">
              {frameworks.map((f) => (
                <button key={f.name} role="tab" id={`mt-${f.name}`} aria-selected={selected === f.name} aria-controls="mod-code" type="button"
                  className="btn btn--secondary btn--sm" onClick={() => setFramework(f.name)}>{f.name}</button>
              ))}
            </div>
            {selected && <CodeViewer component={{ code: d.code }} framework={selected} panelId="mod-code" labelledBy={`mt-${selected}`} />}
          </section>
        </div>

        <div>
          <section className="community__card" aria-labelledby="who-h">
            <h2 id="who-h">Contributor</h2>
            {d.contributor ? (
              <dl className="community__dl">
                <dt>Name</dt><dd>{d.contributor.fullName}</dd>
                <dt>Username</dt><dd><Link to={`/users/${encodeURIComponent(d.contributor.username)}`}>@{d.contributor.username}</Link></dd>
                <dt>Member since</dt><dd>{formatDate(d.contributor.memberSince)}</dd>
                <dt>Submissions</dt><dd>{d.contributor.submissions} ({d.contributor.published} published)</dd>
              </dl>
            ) : (
              <p className="panel__note">This was submitted before accounts existed, so it is not linked to an account.</p>
            )}
          </section>

          <section className="community__card" aria-labelledby="act-h">
            <h2 id="act-h">Actions</h2>
            {blockedReason && <p className="community__notice" role="status">{blockedReason}</p>}
            {!blockedReason && available.length === 0 && <p>No further actions: this submission is {STATUS_LABELS[d.status]?.toLowerCase()}.</p>}
            {!pending && available.length > 0 && (
              <div className="community__row">
                {available.map(([name, a]) => (
                  <button key={name} type="button" className={a.primary ? 'btn btn--primary' : 'btn btn--secondary'} onClick={() => start(name)}>{a.label}</button>
                ))}
              </div>
            )}
            {pending && (
              <div className="mod__confirm" role="alertdialog" aria-labelledby="confirm-h">
                <p id="confirm-h"><strong>{action.confirm}</strong></p>
                {action.input && (
                  <div className="field">
                    <label className="field__label" htmlFor="m-text">
                      {action.input === 'reason' ? `Message to the contributor (required, at least ${REASON_MIN} characters)` : 'Internal note (optional, moderators only)'}
                    </label>
                    <textarea id="m-text" className="input" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)}
                      style={{ height: 'auto', paddingBlock: 'var(--space-3)' }} />
                  </div>
                )}
                {error && <p className="community__error" role="alert">{error}</p>}
                <div className="community__actions">
                  <button type="button" className="btn btn--secondary" onClick={() => { setPending(null); setError(''); }} disabled={busy}>Cancel</button>
                  <button type="button" className="btn btn--primary" onClick={run} disabled={busy || reasonTooShort} aria-busy={busy || undefined}>
                    {busy ? 'Working…' : `Confirm: ${action.label.toLowerCase()}`}
                  </button>
                </div>
              </div>
            )}
            {!pending && error && <p className="community__error" role="alert">{error}</p>}
          </section>

          <section className="community__card" aria-labelledby="hist-h">
            <h2 id="hist-h">History</h2>
            <ol className="community__timeline">
              {d.history.map((h, i) => (
                <li key={i}>
                  <strong>{h.previousStatus ? `${STATUS_LABELS[h.previousStatus] ?? h.previousStatus} → ` : ''}{STATUS_LABELS[h.newStatus] ?? h.newStatus}</strong>
                  {' · '}{formatDate(h.changedAt)} · {h.changedBy}
                  {h.feedback && <div>{h.feedbackPublic ? 'Shown to contributor: ' : 'Internal: '}{h.feedback}</div>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
