import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/common/Layout';

// Route-level code splitting: each page is its own chunk.
const Home = lazy(() => import('./pages/Home'));
const Explore = lazy(() => import('./pages/Explore'));
const ComponentDetails = lazy(() => import('./pages/ComponentDetails'));
const Playground = lazy(() => import('./pages/Playground'));
const Submit = lazy(() => import('./pages/Submit'));
const NotFound = lazy(() => import('./pages/NotFound'));

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="explore" element={<Explore />} />
        <Route path="components/:id" element={<ComponentDetails />} />
        <Route path="playground" element={<Playground />} />
        <Route path="submit" element={<Submit />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
