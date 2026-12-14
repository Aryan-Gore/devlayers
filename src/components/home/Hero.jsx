import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SearchBar from '../search/SearchBar';
import Icon from '../common/Icon';
import { getCatalogStats } from '../../services/componentService';
import useAsync from '../../hooks/useAsync';
import { exploreHref } from '../../utils/queryParams';
import './Hero.css';

const SUGGESTIONS = ['Button', 'Modal', 'Navbar', 'Table', 'Form'];

// Decorative code window: [className, text] pairs per line.
const CODE_LINES = [
  [['kw', 'export function '], ['fn', 'Button'], ['p', '({ children }) {']],
  [['p', '  return (']],
  [['p', '    <'], ['kw', 'button '], ['attr', 'className'], ['p', '='], ['str', '"dl-btn"'], ['p', '>']],
  [['p', '      {children}']],
  [['p', '    </'], ['kw', 'button'], ['p', '>']],
  [['p', '  );']],
  [['p', '}']],
];

export default function Hero() {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { data: stats } = useAsync(getCatalogStats, []);

  const search = (q) => navigate(exploreHref({ search: q }));

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container hero__inner">
        <div className="hero__copy">
          <span className="hero__badge">
            <Icon name="layers" size={14} />
            Open UI component library
          </span>

          <h1 id="hero-title" className="hero__title">
            Build faster.
            <br />
            <span>Code smarter.</span>
          </h1>

          <p className="hero__desc">
            Discover reusable UI components, preview them live and copy clean HTML, CSS, JavaScript or
            React code straight into your project.
          </p>

          <div className="hero__search">
            <SearchBar
              value={query}
              onChange={setQuery}
              onSubmit={search}
              placeholder="Search buttons, modals, navbars…"
              size="lg"
              dark
              shortcut
            />
            <p className="hero__suggest">
              <span>Try:</span>
              {SUGGESTIONS.map((term) => (
                <Link key={term} to={exploreHref({ search: term })}>{term}</Link>
              ))}
            </p>
          </div>

          <div className="hero__actions">
            <Link to="/explore" className="btn btn--primary btn--lg">
              Explore Components
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link to="/#categories" className="btn btn--ghost-light btn--lg">Browse categories</Link>
          </div>

          {/* Real numbers computed from the catalog; hidden (not faked) until loaded. */}
          <dl className="hero__stats" aria-label="Catalog statistics">
            <div><dt>Components</dt><dd>{stats?.components ?? '\u00a0'}</dd></div>
            <div><dt>Categories</dt><dd>{stats?.categories ?? '\u00a0'}</dd></div>
            <div><dt>Frameworks</dt><dd>{stats?.frameworks ?? '\u00a0'}</dd></div>
          </dl>
        </div>

        {/* Decorative stack of "layers": preview over code. */}
        <div className="hero__visual" aria-hidden="true">
          <div className="layer layer--back" />
          <div className="layer layer--mid">
            <span className="layer__label">Preview</span>
            <div className="layer__preview">
              <span className="layer__btn">Get started</span>
              <span className="layer__btn layer__btn--ghost">Docs</span>
            </div>
          </div>
          <div className="layer layer--front">
            <div className="layer__tabs">
              <span>HTML</span>
              <span>CSS</span>
              <span className="is-active">React</span>
            </div>
            <pre className="layer__code">
              {CODE_LINES.map((line, i) => (
                <span key={i} className="layer__line">
                  {line.map(([kind, text], j) => (
                    <span key={j} className={`tok tok--${kind}`}>{text}</span>
                  ))}
                </span>
              ))}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
