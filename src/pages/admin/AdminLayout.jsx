import { Outlet } from 'react-router-dom';
import Seo from '../../components/common/Seo';
import SectionNav from '../../components/account/SectionNav';
import '../../components/account/Account.css';

const ITEMS = [
  { to: '/admin', label: 'Overview', icon: 'activity', end: true },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/categories', label: 'Categories', icon: 'folders' },
  { to: '/admin/audit-logs', label: 'Audit log', icon: 'scroll' },
];

/** Frame of every /admin page. Rendered inside <RequireAuth roles={['ADMIN']}>; the API enforces the role again. */
export default function AdminLayout() {
  return (
    <div className="container area">
      <Seo title="Administration" path="/admin" noindex />
      <header className="area__head">
        <div>
          <h1 className="area__title">Administration</h1>
          <p className="area__lead">Accounts, categories and the audit trail. Every change here is written to the audit log.</p>
        </div>
      </header>
      <SectionNav label="Administration" items={ITEMS} />
      <Outlet />
    </div>
  );
}
