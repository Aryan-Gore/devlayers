import AppProviders from './providers/AppProviders';
import AppRoutes from './routes';

/** Providers + routes. The router itself is supplied by the caller (main.jsx or a test). */
export default function App() {
  return (
    <AppProviders>
      <AppRoutes />
    </AppProviders>
  );
}
