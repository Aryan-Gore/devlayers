import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import Pagination from '../components/pagination/Pagination';
import { CATEGORY_NAMES } from '../data/categories';
import useAsync from '../hooks/useAsync';
import useDebounce from '../hooks/useDebounce';
import { isApiEnabled } from '../services/apiClient';
import { clearModeratorSession, getModeratorToken, setModeratorSession, subscribeModerator } from '../services/moderatorSession';
import { SORTS, STATUSES, STATUS_LABELS, describeModerationError, getSubmissionCounts, listSubmissions } from '../services/moderationService';
import { formatDate } from '../utils/formatters';
import './Community.css';

const PAGE_SIZE = 20;

export function useModeratorToken() {
  return useSyncExternalStore(subscribeModerator, getModeratorToken, () => '');
}

/** The moderator secret is typed in and kept in memory only. It is NOT a user account. */
export function ModeratorGate({ error }) {
  const [token, setToken] = useState('');
  const [name, setName] = useState('');
  return (
    <div className="container community">
      <Seo title="Moderation" path="/moderation" noindex />
      <header className="community__head">
        <h1 className="community__title">Moderation</h1>
        <p className="community__lead">Restricted area. Enter the moderator token to review submissions.</p>
      </header>
      <form className="community__card" onSubmit={(e) => { e.preventDefault(); if (token.trim()) setModeratorSession(token, name); }}>
        <div className="field">
          <label className="field__label" htmlFor="m-token">Moderator token</label>
          <input id="m-token" className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-name">Your name (optional, recorded in the audit log, not verified)</label>
          <input id="m-name" className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </div>
        {error && <p className="community__error" role="alert">{error}</p>}
        <p className="community__notice">The token is held in memory only and is forgotten when you reload or close this tab. It is one shared secret, not an individual account.</p>
        <div className="community__actions"><button className="btn btn--primary" type="submit" disabled={!token.trim()}>Continue</button></div>
      </form>
    </div>
  );
}

export default function Moderation() {
  const token = useModeratorToken();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const sort = params.get('sort') ?? SORTS[0].value;
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const [searchText, setSearchText] = useState(params.get('q') ?? '');
  const search = useDebounce(searchText.trim(), 350);

  const set = (patch) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) (value ? next.set(key, value) : next.delete(key));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const list = useAsync(
    () => (token ? listSubmissions({ status, category, search, sort, page, pageSize: PAGE_SIZE }) : Promise.resolve(null)),
    [token, status, category, search, sort, page],
  );
  const counts = useAsync(() => (token ? getSubmissionCounts() : Promise.resolve(null)), [token, list.data]);

  const [gateError, setGateError] = useState('');
  const authFailed = list.status === 'error' && [401, 404].includes(list.error?.status);
  useEffect(() => {
    if (!authFailed) return;
    setGateError(describeModerationError(list.error));
    clearModeratorSession();
  }, [authFailed, list.error]);

  if (!isApiEnabled()) {
    return (
      <div className="container community">
        <StateMessage icon="alert" title="Moderation needs the API" description="Set VITE_API_BASE_URL to the DevLayers backend to review submissions." />
      </div>
    );
  }
  if (!token) return <ModeratorGate error={gateError} />;
  if (authFailed) return <ModeratorGate error={describeModerationError(list.error)} />;

  const byStatus = counts.data?.byStatus ?? {};
  return (
    <div className="container community">
      <Seo title="Moderation" path="/moderation" noindex />
      <header className="community__head">
        <h1 className="community__title">Moderation</h1>
        <p className="community__lead">Submissions are private until published. “Published” rows are the only ones visible in the public catalog.</p>
        <button type="button" className="btn btn--secondary btn--sm" onClick={clearModeratorSession}>Sign out</button>
      </header>

      <div className="mod__tabs" role="group" aria-label="Filter by status">
        <button type="button" className="mod__tab" aria-pressed={status === ''} onClick={() => set({ status: '' })}>All{counts.data ? ` (${counts.data.total})` : ''}</button>
        {STATUSES.map((s) => (
          <button key={s} type="button" className="mod__tab" aria-pressed={status === s} onClick={() => set({ status: s })}>
            {STATUS_LABELS[s]}{counts.data ? ` (${byStatus[s] ?? 0})` : ''}
          </button>
        ))}
      </div>

      <div className="mod__toolbar">
        <div className="field">
          <label className="field__label" htmlFor="m-search">Search</label>
          <input id="m-search" className="input" type="search" value={searchText} placeholder="Name, slug or author"
            onChange={(e) => { setSearchText(e.target.value); set({ q: e.target.value.trim() }); }} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-category">Category</label>
          <select id="m-category" className="select" value={category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All categories</option>
            {CATEGORY_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="m-sort">Sort by submission date</label>
          <select id="m-sort" className="select" value={sort} onChange={(e) => set({ sort: e.target.value === SORTS[0].value ? '' : e.target.value })}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {list.status === 'error' && (
        <StateMessage icon="alert" tone="error" title="Could not load submissions" description={describeModerationError(list.error)} actions={[{ label: 'Try again', onClick: list.retry, variant: 'primary' }]} />
      )}
      {list.isInitialLoading && <p role="status">Loading submissions…</p>}
      {list.data && list.data.items.length === 0 && <StateMessage title="No submissions match" description="Try another status, category or search." />}
      {list.data && list.data.items.length > 0 && (
        <div className="mod__scroll">
          <table className="mod__table">
            <caption className="sr-only">Submissions</caption>
            <thead><tr><th>Component</th><th>Status</th><th>Category</th><th>Author (unverified)</th><th>Submitted</th></tr></thead>
            <tbody>
              {list.data.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link to={`/moderation/submissions/${item.id}`}>{item.name}</Link>
                    <div>{item.updatesSlug ? <span className="badge">update of {item.updatesSlug}</span> : <code>{item.slug}</code>}</div>
                  </td>
                  <td><span className={`status status--${item.status}`}>{STATUS_LABELS[item.status] ?? item.status}</span> {item.status !== 'PUBLISHED' && <small>not public</small>}</td>
                  <td>{item.category}</td>
                  <td>{item.author}</td>
                  <td><time dateTime={item.submittedAt}>{formatDate(item.submittedAt)}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pagination pagination={list.data.pagination} onPageChange={(p) => set({ page: p > 1 ? String(p) : '' })} pageSizeOptions={[PAGE_SIZE]} onPageSizeChange={() => {}} label="Submissions pages" />}
    </div>
  );
}
