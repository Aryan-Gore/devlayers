import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Seo from '../components/common/Seo';
import StateMessage from '../components/common/StateMessage';
import Pagination from '../components/pagination/Pagination';
import StatusBadge from '../components/account/StatusBadge';
import { CATEGORY_NAMES } from '../data/categories';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import useDebounce from '../hooks/useDebounce';
import { REVIEWED_STATUSES, SORTS, STATUSES, STATUS_LABELS, describeModerationError, getSubmissionCounts, listSubmissions } from '../services/moderationService';
import { formatDate } from '../utils/formatters';
import { ROLE_LABELS } from '../components/navigation/AccountMenu';
import '../components/account/Account.css';
import './Community.css';

const PAGE_SIZE = 20;
/** A preset, not a real status: everything a moderator has already decided on, newest decision first. */
export const RECENTLY_REVIEWED = 'REVIEWED';

/** The API query for the chosen view. "Recently reviewed" sorts by decision date unless a sort was picked. */
export function resolveQuery(status, sort) {
  if (status === RECENTLY_REVIEWED) return { status: REVIEWED_STATUSES, sort: sort || 'reviewedAt:desc' };
  return { status, sort: sort || SORTS[0].value };
}

/** The moderators' queue (/moderation). The server only answers MODERATOR and ADMIN accounts. */
export default function Moderation() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  const sortParam = SORTS.some((s) => s.value === params.get('sort')) ? params.get('sort') : '';
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const [searchText, setSearchText] = useState(params.get('q') ?? '');
  const search = useDebounce(searchText.trim(), 350);

  const set = (patch) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) (value ? next.set(key, value) : next.delete(key));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const query = resolveQuery(status, sortParam);
  const list = useAsync(
    () => listSubmissions({ status: query.status, category, search, sort: query.sort, page, pageSize: PAGE_SIZE }),
    [query.status, category, search, query.sort, page],
  );
  const counts = useAsync(() => getSubmissionCounts(), [list.data]);
  const byStatus = counts.data?.byStatus ?? {};
  const reviewedTotal = REVIEWED_STATUSES.split(',').reduce((sum, key) => sum + (byStatus[key] ?? 0), 0);

  const chip = (value, label, count) => (
    <button key={value || 'all'} type="button" className="chip" aria-pressed={status === value} onClick={() => set({ status: value })}>
      {label}{counts.data && count !== undefined && <span className="chip__count">{count}</span>}
    </button>
  );

  return (
    <div className="container area">
      <Seo title="Moderation" path="/moderation" noindex />
      <header className="area__head">
        <div>
          <h1 className="area__title">Moderation</h1>
          <p className="area__lead">
            Signed in as {user?.fullName} ({ROLE_LABELS[user?.role] ?? user?.role}). Submissions are private until published; only
            “Published” ones are visible in the public catalog.
          </p>
        </div>
      </header>

      <div className="chips" role="group" aria-label="Filter by status">
        {chip('', 'All', counts.data?.total)}
        {STATUSES.map((value) => chip(value, STATUS_LABELS[value], byStatus[value] ?? 0))}
        {chip(RECENTLY_REVIEWED, 'Recently reviewed', reviewedTotal)}
      </div>

      <div className="toolbar">
        <div className="field toolbar__grow">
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
          <label className="field__label" htmlFor="m-sort">Sort</label>
          <select id="m-sort" className="select" value={sortParam || query.sort} onChange={(e) => set({ sort: e.target.value })}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {list.status === 'error' && (
        <StateMessage icon="alert" tone="error" title="Could not load submissions" description={describeModerationError(list.error)}
          actions={[{ label: 'Try again', onClick: list.retry, variant: 'primary' }]} />
      )}
      {list.isInitialLoading && <p role="status">Loading submissions…</p>}
      {list.data && list.data.items.length === 0 && <StateMessage title="No submissions match" description="Try another status, category or search." />}
      {list.data && list.data.items.length > 0 && (
        <div className="dtable-wrap">
          <table className="dtable">
            <caption className="sr-only">Submissions</caption>
            <thead>
              <tr><th scope="col">Component</th><th scope="col">Status</th><th scope="col">Category</th><th scope="col">Contributor</th><th scope="col">Submitted</th><th scope="col">Reviewer</th></tr>
            </thead>
            <tbody>
              {list.data.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <Link to={`/moderation/submissions/${item.id}`} className="dtable__title">{item.name}</Link>
                    <span className="dtable__sub">{item.updatesSlug ? `update of ${item.updatesSlug}` : item.slug}</span>
                  </td>
                  <td>
                    <StatusBadge status={item.status} />
                    {item.status !== 'PUBLISHED' && <span className="dtable__sub">not public</span>}
                  </td>
                  <td>{item.category}</td>
                  <td>
                    {item.submittedBy ? <>@{item.submittedBy}</> : <span className="badge">Legacy: no account</span>}
                    <span className="dtable__sub">Display name: {item.author}</span>
                  </td>
                  <td><time dateTime={item.submittedAt}>{formatDate(item.submittedAt)}</time></td>
                  <td>{item.claimedBy ? (item.claimedByMe ? 'You' : item.claimedBy) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.data && <Pagination pagination={list.data.pagination} onPageChange={(p) => set({ page: p > 1 ? String(p) : '' })} pageSizeOptions={[PAGE_SIZE]} label="Submissions pages" />}
    </div>
  );
}
