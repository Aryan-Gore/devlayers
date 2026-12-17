import { memo } from 'react';
import { Link } from 'react-router-dom';
import PreviewFrame from '../preview/PreviewFrame';
import FavoriteButton from './FavoriteButton';
import Icon from '../common/Icon';
import './ComponentCard.css';

/**
 * Presentational catalog card: it renders the component summary it is given
 * and holds no filtering or business logic. The single "View details" link is
 * stretched over the whole card, so the card is one keyboard target.
 * `linkState` is forwarded to the details route (used for "Back to Explore").
 */
function ComponentCard({ component, linkState }) {
  const { id, slug, name, description, category, frameworks, author, code, previewType, source } = component;

  return (
    <article className="ccard">
      <div className="ccard__preview">
        <PreviewFrame code={code} title={name} previewType={previewType} />
        {source === 'local' && <span className="badge badge--local ccard__source">Local</span>}
      </div>

      <div className="ccard__body">
        <p className="ccard__category">{category}</p>
        <h3 className="ccard__title">{name}</h3>
        <p className="ccard__desc">{description}</p>

        <ul className="ccard__frameworks" aria-label="Available implementations">
          {frameworks.map((framework) => (
            <li key={framework} className="badge">{framework}</li>
          ))}
        </ul>

        <div className="ccard__footer">
          <span className="ccard__author">
            <Icon name="user" size={14} />
            {author}
          </span>
          <Link to={`/components/${slug}`} state={linkState} className="ccard__link" aria-label={`View details for ${name}`}>
            View details
            <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      </div>

      <FavoriteButton id={id} name={name} className="ccard__fav" />
    </article>
  );
}

export default memo(ComponentCard);
