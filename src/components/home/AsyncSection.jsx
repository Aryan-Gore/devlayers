import { Link } from 'react-router-dom';
import StateMessage from '../common/StateMessage';
import './AsyncSection.css';

/**
 * Homepage section frame: header + (loading skeleton | error with retry | content).
 * `children` is a render function receiving the loaded data.
 */
export default function AsyncSection({ id, eyebrow, title, description, action, subtle = false, request, skeleton, children }) {
  const headingId = `${id}-title`;

  return (
    <section id={id} className={'section' + (subtle ? ' section--subtle' : '')} aria-labelledby={headingId}>
      <div className="container">
        <header className="section__header">
          <div>
            {eyebrow && <p className="section__eyebrow">{eyebrow}</p>}
            <h2 id={headingId} className="section__title">{title}</h2>
            {description && <p className="section__desc">{description}</p>}
          </div>
          {action && (
            <Link to={action.to} className="link-arrow">
              {action.label}
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </header>

        {request.status === 'error' ? (
          <StateMessage
            icon="alert"
            tone="error"
            headingLevel={3}
            title="We couldn’t load this section"
            description="Something went wrong while loading components."
            actions={[{ label: 'Try again', onClick: request.retry, variant: 'primary', icon: 'refresh' }]}
          />
        ) : request.data ? (
          children(request.data)
        ) : (
          skeleton
        )}
      </div>
    </section>
  );
}
