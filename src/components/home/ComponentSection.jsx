import { Link } from 'react-router-dom';
import ComponentGrid from '../cards/ComponentGrid';
import Icon from '../common/Icon';
import cx from '../../utils/cx';

/** A titled homepage section that renders a grid of catalog components. */
export default function ComponentSection({ id, eyebrow, title, description, components, columns = 3, to = '/explore', linkLabel = 'View all', subtle = false }) {
  const headingId = `${id}-title`;
  return (
    <section id={id} className={cx('section', subtle && 'section--subtle')} aria-labelledby={headingId}>
      <div className="container">
        <header className="section__header">
          <div>
            <p className="section__eyebrow">{eyebrow}</p>
            <h2 id={headingId} className="section__title">{title}</h2>
            {description && <p className="section__desc">{description}</p>}
          </div>
          <Link to={to} className="link-arrow">
            {linkLabel}
            <Icon name="arrowRight" size={18} />
          </Link>
        </header>
        <ComponentGrid components={components} columns={columns} />
      </div>
    </section>
  );
}
