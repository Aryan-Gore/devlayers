import { Link } from 'react-router-dom';
import Logo from '../common/Logo';
import { CATEGORIES } from '../../data/categories';
import { exploreHref } from '../../utils/queryParams';
import './Footer.css';

const PRODUCT_LINKS = [
  { label: 'Explore components', to: '/explore' },
  { label: 'Newest components', to: exploreHref({ sort: 'newest' }) },
  { label: 'Saved components', to: exploreHref({ saved: true }) },
  { label: 'Browse categories', to: '/#categories' },
  { label: 'Component Studio', to: '/studio' },
  { label: 'Contribute a component', to: '/contribute' },
  { label: 'Check a submission', to: '/submissions/status' },
];

const FOOTER_CATEGORIES = CATEGORIES.slice(0, 6);

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Logo light />
          <p className="footer__tagline">Build faster. Code smarter.</p>
          <p className="footer__about">
            A library of reusable UI components. Preview them live, then copy clean HTML, CSS, JavaScript or React code.
          </p>
        </div>

        <nav className="footer__col" aria-label="Product">
          <h2 className="footer__heading">Product</h2>
          <ul>
            {PRODUCT_LINKS.map((link) => (
              <li key={link.label}><Link to={link.to}>{link.label}</Link></li>
            ))}
          </ul>
        </nav>

        <nav className="footer__col" aria-label="Popular categories">
          <h2 className="footer__heading">Categories</h2>
          <ul>
            {FOOTER_CATEGORIES.map((category) => (
              <li key={category.name}><Link to={exploreHref({ category: category.name })}>{category.name}</Link></li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="footer__bottom">
        <div className="container footer__legal">
          <p>&copy; {new Date().getFullYear()} DevLayers. All rights reserved.</p>
          <p>Every component is MIT licensed.</p>
        </div>
      </div>
    </footer>
  );
}
