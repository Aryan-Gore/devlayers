import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import { exploreHref } from '../../utils/queryParams';
import { pluralize } from '../../utils/formatters';
import './CategoryCard.css';

export default function CategoryCard({ category }) {
  return (
    <Link to={exploreHref({ category: category.name })} className="catcard">
      <span className="catcard__icon">
        <Icon name={category.icon} size={22} />
      </span>
      <span className="catcard__text">
        <span className="catcard__name">{category.name}</span>
        <span className="catcard__meta">{pluralize(category.count, 'component')}</span>
      </span>
    </Link>
  );
}
