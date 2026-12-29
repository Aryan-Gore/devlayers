import { Link } from 'react-router-dom';
import StateMessage from '../../components/common/StateMessage';
import StatusBadge from '../../components/account/StatusBadge';
import Icon from '../../components/common/Icon';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import { getOverview, listMySubmissions } from '../../services/dashboardService';
import { formatDate } from '../../utils/formatters';
import ErrorState from '../../components/account/ErrorState';

const sum = (byStatus, ...keys) => keys.reduce((total, key) => total + (Number(byStatus?.[key]) || 0), 0);

export default function Overview() {
  const { user } = useAuth();
  const overview = useAsync(() => getOverview(), []);
  const recent = useAsync(() => listMySubmissions({ page: 1, pageSize: 5 }), []);

  if (overview.isInitialLoading) {
    return <div className="stats" role="status" aria-busy="true" aria-label="Loading your overview">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" style={{ height: 88, borderRadius: 14 }} />)}</div>;
  }
  if (overview.status === 'error') return <ErrorState error={overview.error} retry={overview.retry} title="We could not load your overview" />;

  const data = overview.data;
  const byStatus = data.byStatus ?? {};
  const inReview = sum(byStatus, 'PENDING', 'UNDER_REVIEW', 'APPROVED');
  const changes = Number(data.changesRequested ?? byStatus.CHANGES_REQUESTED) || 0;

  return (
    <>
      {changes > 0 && (
        <p className="community__notice community__notice--warn" role="status">
          <Icon name="alert" size={14} />{' '}
          {changes === 1 ? '1 submission needs changes from you.' : `${changes} submissions need changes from you.`}{' '}
          <Link to="/dashboard/submissions?status=CHANGES_REQUESTED">Review the feedback</Link>
        </p>
      )}

      <ul className="stats" aria-label="Your numbers">
        <li><Link to="/dashboard/submissions" className="stat"><span className="stat__label">Submissions</span><span className="stat__value">{data.total ?? 0}</span></Link></li>
        <li><Link to="/dashboard/submissions?status=PUBLISHED" className="stat"><span className="stat__label">Published</span><span className="stat__value">{data.published ?? 0}</span></Link></li>
        <li><Link to="/dashboard/submissions?status=PENDING" className="stat"><span className="stat__label">In review</span><span className="stat__value">{inReview}</span></Link></li>
        <li><Link to="/dashboard/submissions?status=CHANGES_REQUESTED" className={'stat' + (changes > 0 ? ' stat--attention' : '')}><span className="stat__label">Changes requested</span><span className="stat__value">{changes}</span></Link></li>
        <li><Link to="/dashboard/submissions?status=REJECTED" className="stat"><span className="stat__label">Rejected</span><span className="stat__value">{data.rejected ?? 0}</span></Link></li>
        <li><Link to="/dashboard/favorites" className="stat"><span className="stat__label">Saved components</span><span className="stat__value">{data.favorites ?? 0}</span></Link></li>
      </ul>

      <section className="panel" aria-labelledby="recent-h">
        <div className="panel__head">
          <h2 id="recent-h" className="panel__title">Recent submissions</h2>
          <div className="community__row">
            <Link to="/dashboard/submissions" className="btn btn--secondary btn--sm">View all</Link>
            <Link to="/contribute" className="btn btn--primary btn--sm"><Icon name="plus" size={14} /> New submission</Link>
          </div>
        </div>

        {recent.isInitialLoading && <div className="skeleton" style={{ height: 120 }} aria-busy="true" />}
        {recent.status === 'error' && <ErrorState error={recent.error} retry={recent.retry} title="We could not load your submissions" />}
        {recent.status === 'success' && recent.data.items.length === 0 && (
          <StateMessage icon="inbox" title="You have not submitted anything yet"
            description={user?.emailVerified ? 'Build a component, preview it and send it for review.' : 'Verify your email address, then build a component and send it for review.'}
            actions={[{ label: 'Contribute a component', to: '/contribute', variant: 'primary' }]} headingLevel={3} />
        )}
        {recent.status === 'success' && recent.data.items.length > 0 && (
          <ul className="community__list">
            {recent.data.items.map((item) => (
              <li key={item.id} className="community__row" style={{ justifyContent: 'space-between' }}>
                <span>
                  <Link to={`/dashboard/submissions/${item.id}`} className="dtable__title">{item.name}</Link>
                  <span className="dtable__sub">{item.category} · updated {formatDate(item.updatedAt)}</span>
                </span>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
