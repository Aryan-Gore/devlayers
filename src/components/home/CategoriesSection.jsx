import { CATEGORIES } from '../../data/categories';
import { getCategoryCounts } from '../../services/catalogService';
import CategoryCard from '../cards/CategoryCard';
import './CategoriesSection.css';

const counts = getCategoryCounts();

export default function CategoriesSection() {
  return (
    <section id="categories" className="section section--subtle" aria-labelledby="categories-title">
      <div className="container">
        <header className="section__header section__header--center">
          <div>
            <p className="section__eyebrow">Categories</p>
            <h2 id="categories-title" className="section__title">Everything your interface needs</h2>
            <p className="section__desc">Browse fifteen categories, from tiny buttons to full hero sections.</p>
          </div>
        </header>

        <ul className="categories__grid">
          {CATEGORIES.map((category) => (
            <li key={category.name}>
              <CategoryCard category={category} count={counts[category.name] ?? 0} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
