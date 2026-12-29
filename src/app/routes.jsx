import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from '../components/layout/Layout';
import PageFallback from '../components/common/PageFallback';
import RequireAuth from '../components/auth/RequireAuth';
import Unauthorized from '../pages/Unauthorized';
import { ROLES } from '../utils/routeGuards';

// Every page is its own chunk, so the first visit only downloads what it shows.
const Home = lazy(() => import('../pages/Home'));
const Explore = lazy(() => import('../pages/Explore'));
const ComponentDetails = lazy(() => import('../pages/ComponentDetails'));
const Studio = lazy(() => import('../pages/Studio'));
const Contribute = lazy(() => import('../pages/Contribute'));
const SubmissionConfirmation = lazy(() => import('../pages/SubmissionConfirmation'));
const SubmissionStatus = lazy(() => import('../pages/SubmissionStatus'));
const Moderation = lazy(() => import('../pages/Moderation'));
const ModerationDetail = lazy(() => import('../pages/ModerationDetail'));
const VersionHistory = lazy(() => import('../pages/VersionHistory'));
const NotFound = lazy(() => import('../pages/NotFound'));
const Terms = lazy(() => import('../pages/Terms'));
const PublicProfile = lazy(() => import('../pages/PublicProfile'));

const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));
const VerifyEmail = lazy(() => import('../pages/auth/VerifyEmail'));

const DashboardLayout = lazy(() => import('../pages/dashboard/DashboardLayout'));
const Overview = lazy(() => import('../pages/dashboard/Overview'));
const Profile = lazy(() => import('../pages/dashboard/Profile'));
const Submissions = lazy(() => import('../pages/dashboard/Submissions'));
const SubmissionDetail = lazy(() => import('../pages/dashboard/SubmissionDetail'));
const Favorites = lazy(() => import('../pages/dashboard/Favorites'));
const Security = lazy(() => import('../pages/dashboard/Security'));

const AdminLayout = lazy(() => import('../pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('../pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers'));
const AdminCategories = lazy(() => import('../pages/admin/AdminCategories'));
const AdminAuditLogs = lazy(() => import('../pages/admin/AdminAuditLogs'));

const page = (element) => <Suspense fallback={<PageFallback />}>{element}</Suspense>;

/**
 * Route table. Rendered inside a router (BrowserRouter in main.jsx, MemoryRouter in tests).
 *
 * Guards only decide what the browser shows: every API call behind these pages is authorized again by the server.
 *   public            catalog, studio, sign-in pages, public profiles, old-submission lookup
 *   RequireAuth       contribute, dashboard   (any signed-in account)
 *   RequireAuth roles moderation              (MODERATOR, ADMIN) and admin (ADMIN)
 */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={page(<Home />)} />
        <Route path="explore" element={page(<Explore />)} />
        <Route path="components/:slug" element={page(<ComponentDetails />)} />
        <Route path="components/:slug/versions" element={page(<VersionHistory />)} />
        <Route path="studio/*" element={page(<Studio />)} />

        <Route path="login" element={page(<Login />)} />
        <Route path="register" element={page(<Register />)} />
        <Route path="forgot-password" element={page(<ForgotPassword />)} />
        <Route path="reset-password" element={page(<ResetPassword />)} />
        <Route path="verify-email" element={page(<VerifyEmail />)} />
        <Route path="terms" element={page(<Terms />)} />
        <Route path="users/:username" element={page(<PublicProfile />)} />
        <Route path="unauthorized" element={page(<Unauthorized />)} />
        <Route path="submissions/confirmation" element={page(<SubmissionConfirmation />)} />
        <Route path="submissions/status" element={page(<SubmissionStatus />)} />

        <Route element={<RequireAuth />}>
          <Route path="contribute" element={page(<Contribute />)} />
          <Route path="dashboard" element={page(<DashboardLayout />)}>
            <Route index element={page(<Overview />)} />
            <Route path="profile" element={page(<Profile />)} />
            <Route path="submissions" element={page(<Submissions />)} />
            <Route path="submissions/:id" element={page(<SubmissionDetail />)} />
            <Route path="favorites" element={page(<Favorites />)} />
            <Route path="security" element={page(<Security />)} />
          </Route>
        </Route>

        <Route element={<RequireAuth roles={[ROLES.MODERATOR, ROLES.ADMIN]} />}>
          <Route path="moderation" element={page(<Moderation />)} />
          <Route path="moderation/submissions/:id" element={page(<ModerationDetail />)} />
        </Route>

        <Route path="admin" element={<RequireAuth roles={[ROLES.ADMIN]}>{page(<AdminLayout />)}</RequireAuth>}>
          <Route index element={page(<AdminOverview />)} />
          <Route path="users" element={page(<AdminUsers />)} />
          <Route path="categories" element={page(<AdminCategories />)} />
          <Route path="audit-logs" element={page(<AdminAuditLogs />)} />
        </Route>

        <Route path="404" element={page(<NotFound />)} />
        <Route path="*" element={page(<NotFound />)} />
      </Route>
    </Routes>
  );
}
