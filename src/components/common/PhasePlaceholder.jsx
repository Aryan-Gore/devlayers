import { Link } from 'react-router-dom';
import Icon from './Icon';
import useDocumentTitle from '../../hooks/useDocumentTitle';
import './PhasePlaceholder.css';

/**
 * Honest stand-in for routes that are built in a later phase. Real navigation,
 * real data where available — never a dead button. Delete a page's usage of
 * this component when that phase lands.
 */
export default function PhasePlaceholder({ phase, title, description, children }) {
  useDocumentTitle(title);

  return (
    <section className="phase">
      <div className="container phase__inner">
        <span className="badge badge--accent">Arrives in {phase}</span>
        <h1 className="phase__title">{title}</h1>
        <p className="phase__desc">{description}</p>
        {children}
        <Link to="/" className="btn btn--secondary phase__back">
          <Icon name="arrowLeft" size={18} />
          Back to homepage
        </Link>
      </div>
    </section>
  );
}
