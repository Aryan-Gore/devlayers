import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ErrorState from '../../components/account/ErrorState';
import Pagination from '../../components/pagination/Pagination';
import StateMessage from '../../components/common/StateMessage';
import { ROLE_LABELS } from '../../components/navigation/AccountMenu';
import { useToast } from '../../context/ToastContext';
import useAsync from '../../hooks/useAsync';
import useAuth from '../../hooks/useAuth';
import useDebounce from '../../hooks/useDebounce';
import { describeAdminError, getUser, listUsers, setUserRole, setUserStatus } from '../../services/adminService';
import { formatDateTime, formatDate } from '../../utils/formatters';

const ROLES = ['USER', 'MODERATOR', 'ADMIN'];
const ACCOUNT_STATUSES = ['ACTIVE', 'SUSPENDED'];
const PAGE_SIZE = 20;
const REASON_MAX = 300;

/** What an administrator can do to one account. The server repeats every rule (never yourself, never an admin). */
const ACTIONS = {
  suspend: { label: 'Suspend account', confirm: 'Suspend this account? Their sessions end at once and they cannot log in until you reactivate it.', reason: true, run: (id, reason) => setUserStatus(id, 'SUSPENDED', reason) },
  reactivate: { label: 'Reactivate account', confirm: 'Reactivate this account? They can log in again.', reason: true, run: (id, reason) => setUserStatus(id, 'ACTIVE', reason) },
  promote: { label: 'Make moderator', confirm: 'Give this person the moderator role? They will be able to review and publish submissions.', run: (id) => setUserRole(id, 'MODERATOR') },
  demote: { label: 'Remove moderator role', confirm: 'Remove the moderator role? They become a regular member.', run: (id) => setUserRole(id, 'USER') },
};

function UserPanel({ id, me, onChanged, onClose }) {
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const detail = useAsync(() => getUser(id), [id, version]);
  const [pending, setPending] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (detail.isInitialLoading) return <div className="skeleton panel" style={{ height: 260 }} aria-busy="true" aria-label="Loading account" />;
  if (detail.status === 'error') {
    return detail.error?.status === 404
      ? <StateMessage icon="searchX" title="Account not found" description="It may have been removed." actions={[{ label: 'Close', onClick: onClose }]} headingLevel={3} />
      : <ErrorState error={detail.error} retry={detail.retry} title="We could not load this account" />;
  }

  const { user, profile, activeSessions, submissions, submissionsByStatus = {}, favorites } = detail.data;
  const isSelf = String(user.id) === String(me?.id);
  const isAdminAccount = user.role === 'ADMIN';
  const locked = isSelf || isAdminAccount;
  const available = locked ? [] : [
    user.status === 'ACTIVE' ? 'suspend' : 'reactivate',
    user.role === 'MODERATOR' ? 'demote' : 'promote',
  ];
  const canPromote = user.emailVerified && user.status === 'ACTIVE';

  const confirm = async () => {
    const action = ACTIONS[pending];
    setBusy(true);
    setError('');
    try {
      await action.run(user.id, reason);
      toast.show(`${action.label}: done.`, { type: 'success' });
      setPending(null);
      setReason('');
      setVersion((value) => value + 1);
      onChanged();
    } catch (caught) {
      setError(describeAdminError(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="user-h">
      <div className="panel__head">
        <h3 id="user-h" className="panel__title">{user.fullName}</h3>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>Close</button>
      </div>
      <dl className="kv">
        <dt>Username</dt><dd>@{user.username}</dd>
        <dt>Email</dt><dd>{user.email} {user.emailVerified ? <span className="badge badge--accent">Verified</span> : <span className="badge">Not verified</span>}</dd>
        <dt>Role</dt><dd>{ROLE_LABELS[user.role] ?? user.role}</dd>
        <dt>Status</dt><dd>{user.status === 'ACTIVE' ? 'Active' : 'Suspended'}</dd>
        <dt>Joined</dt><dd>{formatDateTime(user.createdAt)}</dd>
        <dt>Last login</dt><dd>{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}</dd>
        <dt>Open sessions</dt><dd>{activeSessions}</dd>
        <dt>Submissions</dt><dd>{submissions}{Object.keys(submissionsByStatus).length > 0 && ` (${Object.entries(submissionsByStatus).filter(([, n]) => n > 0).map(([status, n]) => `${n} ${status.toLowerCase().replace('_', ' ')}`).join(', ')})`}</dd>
        <dt>Saved components</dt><dd>{favorites}</dd>
        {profile?.bio && <><dt>Bio</dt><dd>{profile.bio}</dd></>}
      </dl>

      <h4 className="panel__title" style={{ marginTop: 'var(--space-5)', fontSize: 'var(--text-base)' }}>Actions</h4>
      {locked && <p className="panel__note">{isSelf ? 'You cannot change your own account here.' : 'Administrator accounts cannot be changed through the API. See the README for how to manage them.'}</p>}
      {!locked && !canPromote && user.role === 'USER' && <p className="panel__note">Only active accounts with a verified email address can become moderators.</p>}

      {!pending && available.length > 0 && (
        <div className="community__row">
          {available.map((name) => (
            <button key={name} type="button" className="btn btn--secondary btn--sm"
              onClick={() => { setPending(name); setReason(''); setError(''); }} disabled={name === 'promote' && !canPromote}>
              {ACTIONS[name].label}
            </button>
          ))}
        </div>
      )}

      {pending && (
        <div className="mod__confirm" role="alertdialog" aria-labelledby="admin-confirm-h">
          <p id="admin-confirm-h"><strong>{ACTIONS[pending].confirm}</strong></p>
          {ACTIONS[pending].reason && (
            <div className="field">
              <label className="field__label" htmlFor="admin-reason">Reason (optional, kept in the audit log)</label>
              <textarea id="admin-reason" className="input" rows={3} maxLength={REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)}
                style={{ height: 'auto', paddingBlock: 'var(--space-3)' }} />
            </div>
          )}
          {error && <p className="community__error" role="alert">{error}</p>}
          <div className="community__actions">
            <button type="button" className="btn btn--secondary" onClick={() => { setPending(null); setError(''); }} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={confirm} disabled={busy} aria-busy={busy || undefined}>{busy ? 'Working…' : 'Confirm'}</button>
          </div>
        </div>
      )}
      {!pending && error && <p className="community__error" role="alert">{error}</p>}
    </section>
  );
}

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [params, setParams] = useSearchParams();
  const role = ROLES.includes(params.get('role')) ? params.get('role') : '';
  const status = ACCOUNT_STATUSES.includes(params.get('status')) ? params.get('status') : '';
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const selected = params.get('user') ?? '';
  const [searchText, setSearchText] = useState(params.get('q') ?? '');
  const search = useDebounce(searchText.trim(), 350);
  const [version, setVersion] = useState(0);

  const set = (patch, { keepPage = false } = {}) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) (value ? next.set(key, value) : next.delete(key));
    if (!keepPage && !('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  const list = useAsync(() => listUsers({ search, role, status, page, pageSize: PAGE_SIZE }), [search, role, status, page, version]);

  return (
    <div className={selected ? 'splitview' : undefined}>
      <section aria-labelledby="users-h">
        <h2 id="users-h" className="sr-only">Users</h2>
        <div className="toolbar">
          <div className="field toolbar__grow">
            <label className="field__label" htmlFor="u-search">Search by username or email</label>
            <input id="u-search" className="input" type="search" value={searchText} autoComplete="off"
              onChange={(e) => { setSearchText(e.target.value); set({ q: e.target.value.trim() }); }} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="u-role">Role</label>
            <select id="u-role" className="select" value={role} onChange={(e) => set({ role: e.target.value })}>
              <option value="">All roles</option>
              {ROLES.map((value) => <option key={value} value={value}>{ROLE_LABELS[value]}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field__label" htmlFor="u-status">Status</label>
            <select id="u-status" className="select" value={status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Any status</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        {list.isInitialLoading && <div className="skeleton" style={{ height: 240 }} aria-busy="true" aria-label="Loading users" />}
        {list.status === 'error' && <ErrorState error={list.error} retry={list.retry} title="We could not load the users" />}
        {list.data && list.data.items.length === 0 && <StateMessage icon="searchX" title="No users match" description="Try another search or filter." headingLevel={3} />}
        {list.data && list.data.items.length > 0 && (
          <>
            <div className="dtable-wrap">
              <table className="dtable">
                <caption className="sr-only">Accounts</caption>
                <thead><tr><th scope="col">Account</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Joined</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {list.data.items.map((item) => (
                    <tr key={item.id} className={String(item.id) === selected ? 'dtable__selected' : undefined}>
                      <td>
                        <span className="dtable__title">{item.fullName}</span>
                        <span className="dtable__sub">@{item.username} · {item.email}</span>
                      </td>
                      <td>{ROLE_LABELS[item.role] ?? item.role}</td>
                      <td>
                        {item.status === 'ACTIVE' ? 'Active' : <strong>Suspended</strong>}
                        {!item.emailVerified && <span className="dtable__sub">Email not verified</span>}
                      </td>
                      <td>{formatDate(item.createdAt)}</td>
                      <td><button type="button" className="btn btn--secondary btn--sm" aria-label={`Manage ${item.username}`} onClick={() => set({ user: String(item.id) }, { keepPage: true })}>Manage</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagination={list.data.pagination} onPageChange={(p) => set({ page: p > 1 ? String(p) : '' }, { keepPage: true })} pageSizeOptions={[PAGE_SIZE]} label="Users pages" />
          </>
        )}
      </section>

      {selected && (
        <UserPanel key={selected} id={selected} me={me} onChanged={() => setVersion((value) => value + 1)} onClose={() => set({ user: '' }, { keepPage: true })} />
      )}
    </div>
  );
}
