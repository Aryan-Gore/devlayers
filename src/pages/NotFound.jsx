import { Link } from 'react-router-dom';
import Icon from '../components/common/Icon';
import useDocumentTitle from '../hooks/useDocumentTitle';
import '../components/common/PhasePlaceholder.css';

export default function NotFound() {
  useDocumentTitle('Page not found');

  return (
    <section className="phase">
      <div className="container phase__inner">
        <span className="badge badge--accent">404</span>
        <h1 className="phase__title">Page not found</h1>
        <p className="phase__desc">The page you’re looking for doesn’t exist or has moved.</p>
        <Link to="/" className="btn btn--primary">
          <Icon name="arrowLeft" size={18} />
          Back to homepage
        </Link>
      </div>
    </section>
  );
}
