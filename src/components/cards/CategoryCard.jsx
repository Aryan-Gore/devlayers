import { Link } from 'react-router-dom';
import Icon from '../common/Icon';
import './CategoryCard.css';

export default function CategoryCard({ category, count }) {
  return (
    <Link to={`/explore?category=${encodeURIComponent(category.name)}`} className="catcard">
      <span className="catcard__icon">
        <Icon name={category.icon} size={22} />
      </span>
      <span className="catcard__text">
        <span className="catcard__name">{category.name}</span>
        <span className="catcard__meta">
          {count} {count === 1 ? 'component' : 'components'}
        </span>
      </span>
    </Link>
  );
}
