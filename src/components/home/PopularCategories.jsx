import AsyncSection from './AsyncSection';
import CategoryCard from '../cards/CategoryCard';
import useAsync from '../../hooks/useAsync';
import { getCategorySummaries } from '../../services/componentService';
import './PopularCategories.css';

const SKELETON_COUNT = 8;

export default function PopularCategories() {
  const request = useAsync(getCategorySummaries, []);

  return (
    <AsyncSection
      id="categories"
      eyebrow="Categories"
      title="Popular categories"
      description="Jump straight to the kind of component you need."
      action={{ label: 'Browse everything', to: '/explore' }}
      request={request}
      skeleton={
        <ul className="catgrid" aria-hidden="true">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <li key={i}><span className="skeleton catgrid__skel" /></li>
          ))}
        </ul>
      }
    >
      {(categories) => (
        <ul className="catgrid">
          {categories.slice(0, SKELETON_COUNT).map((category) => (
            <li key={category.name}><CategoryCard category={category} /></li>
          ))}
        </ul>
      )}
    </AsyncSection>
  );
}
