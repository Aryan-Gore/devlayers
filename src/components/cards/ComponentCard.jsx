import { memo } from 'react';
import { Link } from 'react-router-dom';
import PreviewFrame from '../preview/PreviewFrame';
import Icon from '../common/Icon';
import { formatCompact } from '../../utils/format';
import './ComponentCard.css';

/**
 * Catalog card. The title link is stretched over the whole card (::after) so the
 * entire card is one keyboard-focusable target, while the sandboxed thumbnail
 * stays purely decorative.
 */
function ComponentCard({ component }) {
  const { id, name, description, category, frameworks, stats, code } = component;

  return (
    <article className="ccard">
      <div className="ccard__preview">
        <PreviewFrame code={code} title={name} />
      </div>

      <div className="ccard__body">
        <p className="ccard__category">{category}</p>
        <h3 className="ccard__title">
          <Link to={`/components/${id}`} className="ccard__link">{name}</Link>
        </h3>
        <p className="ccard__desc">{description}</p>

        <div className="ccard__footer">
          <ul className="ccard__frameworks" aria-label="Frameworks">
            {frameworks.map((fw) => (
              <li key={fw} className="badge">{fw}</li>
            ))}
          </ul>
          <span className="ccard__likes" title={`${stats.likes.toLocaleString()} likes`}>
            <Icon name="heart" size={15} />
            {formatCompact(stats.likes)}
          </span>
        </div>
      </div>
    </article>
  );
}

export default memo(ComponentCard);
