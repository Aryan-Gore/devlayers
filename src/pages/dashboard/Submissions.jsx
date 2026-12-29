import { Link, useSearchParams } from 'react-router-dom';
import Pagination from '../../components/pagination/Pagination';
import StateMessage from '../../components/common/StateMessage';
import StatusBadge from '../../components/account/StatusBadge';
import useAsync from '../../hooks/useAsync';
import { SUBMISSION_STATUSES, getOverview, listMySubmissions } from '../../services/dashboardService';
import { STATUS_LABELS } from '../../services/moderationService';
import { formatDate } from '../../utils/formatters';
import ErrorState from '../../components/account/ErrorState';

const SIZES = [10, 20, 50];

/** Reads ?status=&page=&size= defensively: anything unexpected falls back to the default. */
export function readListParams(params) {
  const status = SUBMISSION_STATUSES.includes(params.get('status')) ? params.get('status') : '';
  const page = Math.max(Number.parseInt(params.get('page') ?? '1', 10) || 1, 1);
  const requested = Number(params.get('size'));
  return { status, page, pageSize: SIZES.includes(requested) ? requested : SIZES[0] };
}

export default function Submissions() {
  const [params, setParams] = useSearchParams();
  const { status, page, pageSize } = readListParams(params);
  const list = useAsync(() => listMySubmissions({ status, page, pageSize }), [status, page, pageSize]);
  const counts = useAsync(() => getOverview(), []);
  const byStatus = counts.data?.byStatus ?? {};

  const change = (patch) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' || value === null || value === undefined || (key === 'page' && value === 1)) next.delete(key);
      else next.set(key, String(value));
    }
    setParams(next);
  };
  const chooseStatus = (value) => change({ status: value, page: 1 });

  const items = list.data?.items ?? [];
  const total = counts.data?.total;

  return (
    <section aria-labelledby="subs-h">
      <div className="panel__head">
        <h2 id="subs-h" className="panel__title">My submissions</h2>
        <Link to="/contribute" className="btn btn--primary btn--sm">New submission</Link>
      </div>

      <div className="chips" role="group" aria-label="Filter by status">
        <button type="button" className="chip" aria-pressed={status === ''} onClick={() => chooseStatus('')}>
          All{typeof total === 'number' && <span className="chip__count">{total}</span>}
        </button>
        {SUBMISSION_STATUSES.map((value) => (
          <button key={value} type="button" className="chip" aria-pressed={status === value} onClick={() => chooseStatus(value)}>
            {STATUS_LABELS[value]}
            {counts.data && <span className="chip__count">{byStatus[value] ?? 0}</span>}
          </button>
        ))}
      </div>

      {list.isInitialLoading && <div className="skeleton" style={{ height: 220 }} aria-busy="true" aria-label="Loading submissions" />}
      {list.status === 'error' && <ErrorState error={list.error} retry={list.retry} title="We could not load your submissions" />}

      {list.status === 'success' && items.length === 0 && (
        status
          ? <StateMessage icon="searchX" title={`No ${STATUS_LABELS[status].toLowerCase()} submissions`} description="Try another status."
              actions={[{ label: 'Show all submissions', onClick: () => chooseStatus('') }]} />
          : <StateMessage icon="inbox" title="You have not submitted anything yet"
              description="Build a component, preview it live and send it for review."
              actions={[{ label: 'Contribute a component', to: '/contribute', variant: 'primary' }]} />
      )}

      {items.length > 0 && (
        <>
          <div className="dtable-wrap" aria-busy={list.isLoading || undefined}>
            <table className="dtable">
              <caption className="sr-only">Your submissions</caption>
              <thead>
                <tr><th scope="col">Component</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Updated</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link to={`/dashboard/submissions/${item.id}`} className="dtable__title">{item.name}</Link>
                      <span className="dtable__sub">{item.slug}{item.update && ' · new version of an existing component'}</span>
                      {item.legacy && <span className="badge">Legacy</span>}
                    </td>
                    <td>{item.category}</td>
                    <td>
                      <StatusBadge status={item.status} />
                      {item.feedback && (item.status === 'CHANGES_REQUESTED' || item.status === 'REJECTED') && <span className="dtable__sub">Moderator feedback available</span>}
                    </td>
                    <td>{formatDate(item.updatedAt)}</td>
                    <td>
                      <div className="dtable__actions">
                        <Link to={`/dashboard/submissions/${item.id}`} className="btn btn--secondary btn--sm">View</Link>
                        {item.canEdit && <Link to={`/contribute?edit=${encodeURIComponent(item.id)}`} className="btn btn--secondary btn--sm">Edit</Link>}
                        {item.status === 'PUBLISHED' && item.publishedSlug && <Link to={`/components/${item.publishedSlug}`} className="btn btn--secondary btn--sm">Open</Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={list.data.pagination} onPageChange={(value) => change({ page: value })}
            onPageSizeChange={(value) => change({ size: value === SIZES[0] ? '' : value, page: 1 })} pageSizeOptions={SIZES} label="Submissions pages" />
        </>
      )}
    </section>
  );
}
