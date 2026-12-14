import { useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from '../navigation/Navbar';
import Footer from '../navigation/Footer';
import ErrorBoundary from '../common/ErrorBoundary';
import ScrollManager from './ScrollManager';
import './Layout.css';

/** App shell: skip link, header, <main>, footer. A crash inside a page never takes the shell down. */
export default function Layout() {
  const mainRef = useRef(null);
  const { pathname } = useLocation();

  return (
    <div className="layout">
      <a className="skip-link" href="#main">Skip to main content</a>
      <ScrollManager mainRef={mainRef} />
      <Navbar />
      <main id="main" ref={mainRef} className="layout__main" tabIndex={-1}>
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
