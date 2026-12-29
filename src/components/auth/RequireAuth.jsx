import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { decideAccess } from '../../utils/routeGuards';
import PageFallback from '../common/PageFallback';
import StateMessage from '../common/StateMessage';
import Unauthorized from '../../pages/Unauthorized';

/**
 * Route guard. Wrap protected routes with it (as a layout route, or around children):
 *
 *   <Route element={<RequireAuth />}> ...needs any signed-in account...
 *   <Route element={<RequireAuth roles={['MODERATOR', 'ADMIN']} />}> ...needs one of these roles...
 *
 * This only decides what the browser SHOWS. Every protected API call is checked again on the server, so editing
 * the page state in dev tools reveals nothing: the data is simply not sent to someone without the role.
 */
export default function RequireAuth({ roles, children }) {
  const { status, user, apiAvailable } = useAuth();
  const location = useLocation();

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage
          icon="info"
          title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so sign-in is switched off. Set VITE_API_BASE_URL to enable accounts."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]}
        />
      </div>
    );
  }

  const decision = decideAccess({ status, user }, roles);
  if (decision === 'loading') return <PageFallback />;
  if (decision === 'login') {
    const { pathname, search, hash } = location;
    return <Navigate to="/login" state={{ from: { pathname, search, hash } }} replace />;
  }
  if (decision === 'forbidden') return <Unauthorized />;
  return children ?? <Outlet />;
}
