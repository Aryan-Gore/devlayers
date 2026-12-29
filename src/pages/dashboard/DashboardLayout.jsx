import { Outlet } from 'react-router-dom';
import Seo from '../../components/common/Seo';
import Avatar from '../../components/common/Avatar';
import SectionNav from '../../components/account/SectionNav';
import VerifyEmailBanner from '../../components/auth/VerifyEmailBanner';
import { ROLE_LABELS } from '../../components/navigation/AccountMenu';
import useAuth from '../../hooks/useAuth';
import '../../components/account/Account.css';

const ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: 'layers', end: true },
  { to: '/dashboard/submissions', label: 'My submissions', icon: 'clipboard' },
  { to: '/dashboard/favorites', label: 'Saved components', icon: 'bookmark' },
  { to: '/dashboard/profile', label: 'Profile', icon: 'userRound' },
  { to: '/dashboard/security', label: 'Security', icon: 'key' },
];

/** Frame of every /dashboard page: who you are, the email reminder, the section links. Rendered inside RequireAuth. */
export default function DashboardLayout() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="container area">
      <Seo title="Dashboard" path="/dashboard" noindex />
      <header className="area__head">
        <Avatar name={user.fullName} src={user.profile?.avatarUrl} size={56} />
        <div>
          <h1 className="area__title">Your dashboard</h1>
          <p className="area__lead">{user.fullName} · @{user.username} · {ROLE_LABELS[user.role] ?? user.role}</p>
        </div>
      </header>
      <VerifyEmailBanner />
      <SectionNav label="Dashboard" items={ITEMS} />
      <Outlet />
    </div>
  );
}
