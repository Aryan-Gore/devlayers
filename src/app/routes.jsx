import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from '../components/layout/Layout';
import PageFallback from '../components/common/PageFallback';

// Every page is its own chunk, so the first visit only downloads what it shows.
const Home = lazy(() => import('../pages/Home'));
const Explore = lazy(() => import('../pages/Explore'));
const ComponentDetails = lazy(() => import('../pages/ComponentDetails'));
const Studio = lazy(() => import('../pages/Studio'));
const NotFound = lazy(() => import('../pages/NotFound'));

/** Route table. Rendered inside a router (BrowserRouter in main.jsx, MemoryRouter in tests). */
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Suspense fallback={<PageFallback />}><Home /></Suspense>} />
        <Route path="explore" element={<Suspense fallback={<PageFallback />}><Explore /></Suspense>} />
        <Route path="components/:slug" element={<Suspense fallback={<PageFallback />}><ComponentDetails /></Suspense>} />
        <Route path="studio/*" element={<Suspense fallback={<PageFallback />}><Studio /></Suspense>} />
        <Route path="404" element={<Suspense fallback={<PageFallback />}><NotFound /></Suspense>} />
        <Route path="*" element={<Suspense fallback={<PageFallback />}><NotFound /></Suspense>} />
      </Route>
    </Routes>
  );
}
