import { Link } from 'react-router-dom';
import ErrorState from '../../components/account/ErrorState';
import StatusBadge from '../../components/account/StatusBadge';
import StateMessage from '../../components/common/StateMessage';
import useAsync from '../../hooks/useAsync';
import { getStatistics } from '../../services/adminService';
import { STATUSES } from '../../services/moderationService';
import AuditTable from './AuditTable';

const ROLE_ORDER = ['USER', 'MODERATOR', 'ADMIN'];

export default function AdminOverview() {
  const state = useAsync(() => getStatistics(), []);

  if (state.isInitialLoading) {
    return <div className="stats" role="status" aria-busy="true" aria-label="Loading statistics">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton" style={{ height: 88, borderRadius: 14 }} />)}</div>;
  }
  if (state.status === 'error') return <ErrorState error={state.error} retry={state.retry} title="We could not load the statistics" />;

  const { users, submissions, submissionsByStatus = {}, pendingQueue, publishedComponents, recentActivity = [] } = state.data;
  const byRole = users?.byRole ?? {};

  return (
    <>
      <h2 className="panel__title">Accounts</h2>
      <ul className="stats" aria-label="Account numbers">
        <li><Link to="/admin/users" className="stat"><span className="stat__label">Users</span><span className="stat__value">{users?.total ?? 0}</span></Link></li>
        <li><div className="stat"><span className="stat__label">Email verified</span><span className="stat__value">{users?.verified ?? 0}</span></div></li>
        <li><Link to="/admin/users?status=ACTIVE" className="stat"><span className="stat__label">Active</span><span className="stat__value">{users?.active ?? 0}</span></Link></li>
        <li><Link to="/admin/users?status=SUSPENDED" className={'stat' + ((users?.suspended ?? 0) > 0 ? ' stat--attention' : '')}><span className="stat__label">Suspended</span><span className="stat__value">{users?.suspended ?? 0}</span></Link></li>
        <li><div className="stat"><span className="stat__label">Signed in, last 30 days</span><span className="stat__value">{users?.activeLast30Days ?? 0}</span></div></li>
      </ul>

      <div className="splitview" style={{ marginBottom: 'var(--space-6)' }}>
        <section className="panel" aria-labelledby="roles-h">
          <h2 id="roles-h" className="panel__title">Accounts by role</h2>
          <dl className="kv">
            {ROLE_ORDER.map((role) => (<div key={role} style={{ display: 'contents' }}><dt>{role.charAt(0) + role.slice(1).toLowerCase()}</dt><dd>{byRole[role] ?? 0}</dd></div>))}
          </dl>
        </section>
        <section className="panel" aria-labelledby="catalog-h">
          <h2 id="catalog-h" className="panel__title">Catalog</h2>
          <dl className="kv">
            <dt>Published components</dt><dd>{publishedComponents ?? 0}</dd>
            <dt>Waiting for a decision</dt><dd><Link to="/moderation">{pendingQueue ?? 0}</Link></dd>
            <dt>Submissions, all time</dt><dd>{submissions ?? 0}</dd>
          </dl>
        </section>
      </div>

      <section className="panel" aria-labelledby="by-status-h" style={{ marginBottom: 'var(--space-6)' }}>
        <h2 id="by-status-h" className="panel__title">Submissions by status</h2>
        <ul className="tagrow">
          {STATUSES.map((status) => (
            <li key={status}><StatusBadge status={status} /> <strong>{submissionsByStatus[status] ?? 0}</strong></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="recent-h">
        <div className="panel__head">
          <h2 id="recent-h" className="panel__title">Recent activity</h2>
          <Link to="/admin/audit-logs" className="btn btn--secondary btn--sm">Open the audit log</Link>
        </div>
        {recentActivity.length === 0
          ? <StateMessage icon="inbox" title="No activity yet" description="Actions taken on accounts and submissions are listed here." headingLevel={3} />
          : <AuditTable entries={recentActivity} caption="Latest activity" />}
      </section>
    </>
  );
}
