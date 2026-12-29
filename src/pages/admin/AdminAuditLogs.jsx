import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ErrorState from '../../components/account/ErrorState';
import Pagination from '../../components/pagination/Pagination';
import StateMessage from '../../components/common/StateMessage';
import useAsync from '../../hooks/useAsync';
import useDebounce from '../../hooks/useDebounce';
import { listAuditLogs } from '../../services/adminService';
import AuditTable from './AuditTable';

const PAGE_SIZE = 25;
const ENTITY_TYPES = ['USER', 'SUBMISSION', 'CATEGORY'];
/** Suggestions only: the filter is an exact match, and the free-text search finds anything else. */
const KNOWN_ACTIONS = [
  'ADMIN_BOOTSTRAPPED', 'CATEGORY_CREATED', 'CATEGORY_DELETED', 'CATEGORY_UPDATED', 'EMAIL_VERIFIED', 'LOGIN_FAILED',
  'LOGIN_REFUSED_SUSPENDED', 'LOGOUT_ALL', 'PASSWORD_CHANGED', 'PASSWORD_RESET', 'PASSWORD_RESET_REQUESTED',
  'REFRESH_TOKEN_REUSE', 'SUBMISSION_APPROVE', 'SUBMISSION_CLAIM', 'SUBMISSION_CREATED', 'SUBMISSION_EDITED',
  'SUBMISSION_LEGACY_CLAIMED', 'SUBMISSION_PUBLISH', 'SUBMISSION_PUBLISH_FAILED', 'SUBMISSION_REJECT',
  'SUBMISSION_REQUEST_CHANGES', 'SUBMISSION_RESUBMITTED', 'USER_REACTIVATED', 'USER_REGISTERED', 'USER_ROLE_CHANGED', 'USER_SUSPENDED',
];

/** The searchable, paginated audit trail (newest first). The server never stores passwords or tokens in it. */
export default function AdminAuditLogs() {
  const [params, setParams] = useSearchParams();
  const entityType = ENTITY_TYPES.includes(params.get('entityType')) ? params.get('entityType') : '';
  const page = Math.max(Number(params.get('page')) || 1, 1);
  const [searchText, setSearchText] = useState(params.get('q') ?? '');
  const [actionText, setActionText] = useState(params.get('action') ?? '');
  const search = useDebounce(searchText.trim(), 350);
  const action = useDebounce(actionText.trim().toUpperCase(), 350); // action codes are upper case; ask for exactly what the address says

  const set = (patch, { keepPage = false } = {}) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) (value ? next.set(key, value) : next.delete(key));
    if (!keepPage) next.delete('page');
    setParams(next, { replace: true });
  };

  const list = useAsync(() => listAuditLogs({ search, action, entityType, page, pageSize: PAGE_SIZE }), [search, action, entityType, page]);

  return (
    <section aria-labelledby="audit-h">
      <h2 id="audit-h" className="sr-only">Audit log</h2>
      <div className="toolbar">
        <div className="field toolbar__grow">
          <label className="field__label" htmlFor="a-search">Search</label>
          <input id="a-search" className="input" type="search" value={searchText} autoComplete="off" placeholder="Action, target id or details"
            onChange={(e) => { setSearchText(e.target.value); set({ q: e.target.value.trim() }); }} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor="a-action">Action</label>
          <input id="a-action" className="input" list="audit-actions" value={actionText} autoComplete="off" placeholder="e.g. USER_SUSPENDED"
            onChange={(e) => { setActionText(e.target.value); set({ action: e.target.value.trim().toUpperCase() }); }} />
          <datalist id="audit-actions">{KNOWN_ACTIONS.map((value) => <option key={value} value={value} />)}</datalist>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="a-entity">Target type</label>
          <select id="a-entity" className="select" value={entityType} onChange={(e) => set({ entityType: e.target.value })}>
            <option value="">Any</option>
            {ENTITY_TYPES.map((value) => <option key={value} value={value}>{value.charAt(0) + value.slice(1).toLowerCase()}</option>)}
          </select>
        </div>
      </div>

      {list.isInitialLoading && <div className="skeleton" style={{ height: 260 }} aria-busy="true" aria-label="Loading the audit log" />}
      {list.status === 'error' && <ErrorState error={list.error} retry={list.retry} title="We could not load the audit log" />}
      {list.data && list.data.items.length === 0 && <StateMessage icon="searchX" title="No entries match" description="Try another search or filter." headingLevel={3} />}
      {list.data && list.data.items.length > 0 && (
        <>
          <AuditTable entries={list.data.items} />
          <Pagination pagination={list.data.pagination} onPageChange={(p) => set({ page: p > 1 ? String(p) : '' }, { keepPage: true })} pageSizeOptions={[PAGE_SIZE]} label="Audit log pages" />
        </>
      )}
    </section>
  );
}
