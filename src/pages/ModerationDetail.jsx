import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import CodeViewer from '../components/code/CodeViewer';
import LivePreview from '../components/studio/LivePreview';
import useAsync from '../hooks/useAsync';
import { useToast } from '../context/ToastContext';
import { isApiEnabled } from '../services/apiClient';
import { clearModeratorSession } from '../services/moderatorSession';
import { STATUS_LABELS, describeModerationError, getModerationDetail, moderate } from '../services/moderationService';
import { FRAMEWORKS } from '../data/frameworks';
import { formatDate } from '../utils/formatters';
import { ModeratorGate, useModeratorToken } from './Moderation';
import './Community.css';

const ACTIONS = {
  claim: { label: 'Start review', from: 'PENDING', confirm: null },
  approve: { label: 'Approve', from: 'UNDER_REVIEW', confirm: 'Approve this submission? It stays private until you publish it.' },
  reject: { label: 'Reject…', from: 'UNDER_REVIEW', confirm: 'Reject this submission? The contributor will see your reason.' },
  publish: { label: 'Publish to the public catalog', from: 'APPROVED', confirm: 'Publish this component? It becomes visible to everyone and gets a version in the history.' },
};

export default function ModerationDetail() {
  const { id } = useParams();
  const token = useModeratorToken();
  const toast = useToast();
  const detail = useAsync(() => (token ? getModerationDetail(id) : Promise.resolve(null)), [id, token]);
  const [pending, setPending] = useState(null);     // action waiting for confirmation
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [framework, setFramework] = useState('HTML');

  const [gateError, setGateError] = useState('');
  const authFailed = detail.status === 'error' && detail.error?.status === 401;
  useEffect(() => {
    if (!authFailed) return;
    setGateError(describeModerationError(detail.error));
    clearModeratorSession();
  }, [authFailed, detail.error]);

  if (!isApiEnabled()) return <div className="container community"><StateMessage icon="alert" title="Moderation needs the API" /></div>;
  if (!token) return <ModeratorGate error={gateError} />;
  if (authFailed) return <ModeratorGate error={describeModerationError(detail.error)} />;
  if (detail.status === 'error') {
    return (
      <div className="container community">
        <StateMessage icon="alert" tone="error" title="Could not load this submission" description={describeModerationError(detail.error)}
          actions={[{ label: 'Back to the queue', to: '/moderation' }, { label: 'Try again', onClick: detail.retry, variant: 'primary' }]} />
      </div>
    );
  }
  const d = detail.data;
  if (!d) return <div className="container community"><p role="status">Loading submission…</p></div>;

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const body = pending === 'reject' ? { reason: text } : { note: text || undefined };
      await moderate(id, pending, body);
      toast.show(`${ACTIONS[pending].label.replace('…', '')} done.`, { type: 'success' });
      setPending(null);
      setText('');
      detail.retry();
    } catch (err) {
      setError(describeModerationError(err));
      detail.retry();
    } finally {
      setBusy(false);
    }
  };

  const start = (action) => {
    setPending(action);
    setText('');
    setError('');
  };
  const available = Object.entries(ACTIONS).filter(([, a]) => a.from === d.status);
  const frameworks = FRAMEWORKS.filter((f) => d.frameworks.includes(f.name));
  const selected = frameworks.find((f) => f.name === framework) ? framework : frameworks[0]?.name;

  return (
    <div className="container community">
      <Seo title={`Review ${d.name}`} path={`/moderation/submissions/${id}`} noindex />
      <p><Link to="/moderation">← Back to the queue</Link></p>
      <header className="community__head">
        <h1 className="community__title">{d.name}</h1>
        <p className="community__row">
          <span className={`status status--${d.status}`}>{STATUS_LABELS[d.status] ?? d.status}</span>
          <strong>{d.publiclyVisible ? 'Public: visible in the catalog' : 'Not public: only moderators can see this'}</strong>
          {d.publishedSlug && <Link to={`/components/${d.publishedSlug}`}>Open public page</Link>}
        </p>
      </header>

      {d.validationProblems.length > 0 && (
        <section className="community__card" role="alert" aria-labelledby="vp-h">
          <h2 id="vp-h">Validation problems</h2>
          <ul className="mod__problems">{d.validationProblems.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      )}
      {d.warnings.length > 0 && <p className="community__notice community__notice--warn" role="status">{d.warnings.join(' ')}</p>}

      <section className="community__card" aria-labelledby="meta-h">
        <h2 id="meta-h">Contributor-provided details <small>(unverified)</small></h2>
        <dl className="community__dl">
          <dt>Slug</dt><dd><code>{d.slug}</code></dd>
          <dt>Description</dt><dd>{d.description}</dd>
          <dt>Category</dt><dd>{d.category}</dd>
          <dt>Author</dt><dd>{d.author}</dd>
          <dt>License</dt><dd>{d.license}</dd>
          <dt>Preview type</dt><dd>{d.previewType}</dd>
          <dt>Frameworks</dt><dd>{d.frameworks.join(', ')}</dd>
          <dt>Tags</dt><dd>{d.tags.join(', ')}</dd>
          <dt>Submitted</dt><dd>{formatDate(d.submittedAt)}</dd>
          {d.updatesSlug && <><dt>Update of</dt><dd><code>{d.updatesSlug}</code> ({d.versionBump} bump): {d.versionDescription}</dd></>}
          {d.claimedBy && <><dt>Claimed by</dt><dd>{d.claimedBy}</dd></>}
          {d.rejectionReason && <><dt>Rejection reason</dt><dd>{d.rejectionReason}</dd></>}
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

      <section className="community__card" aria-labelledby="act-h">
        <h2 id="act-h">Actions</h2>
        {available.length === 0 && <p>No further actions: this submission is {STATUS_LABELS[d.status]?.toLowerCase()}.</p>}
        {!pending && available.length > 0 && (
          <div className="community__row">
            {available.map(([action, a]) => (
              <button key={action} type="button" className={action === 'publish' || action === 'claim' ? 'btn btn--primary' : 'btn btn--secondary'} onClick={() => start(action)}>
                {a.label}
              </button>
            ))}
          </div>
        )}
        {pending && (
          <div className="mod__confirm" role="alertdialog" aria-labelledby="confirm-h">
            <p id="confirm-h"><strong>{ACTIONS[pending].confirm ?? 'Start reviewing this submission?'}</strong></p>
            {pending !== 'claim' && (
              <div className="field">
                <label className="field__label" htmlFor="m-text">{pending === 'reject' ? 'Reason (shown to the contributor, at least 5 characters)' : 'Internal note (optional, moderators only)'}</label>
                <textarea id="m-text" className="input" rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
              </div>
            )}
            {error && <p className="community__error" role="alert">{error}</p>}
            <div className="community__actions">
              <button type="button" className="btn btn--secondary" onClick={() => { setPending(null); setError(''); }} disabled={busy}>Cancel</button>
              <button type="button" className="btn btn--primary" onClick={run} disabled={busy || (pending === 'reject' && text.trim().length < 5)} aria-busy={busy || undefined}>
                {busy ? 'Working…' : `Confirm ${ACTIONS[pending].label.replace('…', '').toLowerCase()}`}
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
              <strong>{h.previousStatus ? `${STATUS_LABELS[h.previousStatus]} → ` : ''}{STATUS_LABELS[h.newStatus] ?? h.newStatus}</strong> · {formatDate(h.changedAt)} · {h.changedBy}
              {h.feedback && <div>{h.feedbackPublic ? 'Shown to contributor: ' : 'Internal: '}{h.feedback}</div>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
