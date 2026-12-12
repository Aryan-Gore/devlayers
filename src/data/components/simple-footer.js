export default {
  id: 'simple-footer',
  name: 'Simple Footer',
  description: 'A tidy multi-column footer with link groups and an auto-updating year.',
  category: 'Footers',
  frameworks: ['HTML', 'React'],
  tags: ['footer', 'links', 'layout', 'site'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-09-25',
  featured: false,
  stats: { likes: 498, copies: 1720 },
  dependencies: ['react'],
  docs: 'Link groups are plain lists, so adding a column is one new block. The copyright year is computed at runtime and never goes stale.',
  code: {
    html: `<footer class="dl-footer">
  <div class="dl-footer__brand">
    <strong>Acme</strong>
    <p>Tools for teams who care about craft.</p>
  </div>
  <nav class="dl-footer__col" aria-label="Product">
    <h4>Product</h4>
    <a href="#">Features</a>
    <a href="#">Pricing</a>
    <a href="#">Changelog</a>
  </nav>
  <nav class="dl-footer__col" aria-label="Company">
    <h4>Company</h4>
    <a href="#">About</a>
    <a href="#">Careers</a>
    <a href="#">Contact</a>
  </nav>
  <p class="dl-footer__legal">&copy; <span id="dl-year">2026</span> Acme Inc. All rights reserved.</p>
</footer>`,
    css: `.dl-footer {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1fr;
  gap: 32px;
  width: 100%;
  max-width: 680px;
  padding: 32px;
  border-radius: 18px;
  background: #111827;
  color: #D1D5DB;
}

.dl-footer__brand strong {
  color: #fff;
  font-size: 18px;
}

.dl-footer__brand p {
  margin: 8px 0 0;
  max-width: 26ch;
  color: #9CA3AF;
  font-size: 14px;
}

.dl-footer__col {
  display: grid;
  align-content: start;
  gap: 10px;
}

.dl-footer__col h4 {
  margin: 0 0 4px;
  color: #fff;
  font-size: 13px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.dl-footer__col a {
  color: #9CA3AF;
  font-size: 14px;
  text-decoration: none;
  transition: color 160ms ease;
}

.dl-footer__col a:hover {
  color: #F43F5E;
}

.dl-footer__legal {
  grid-column: 1 / -1;
  margin: 0;
  padding-top: 20px;
  border-top: 1px solid #1F2937;
  color: #6B7280;
  font-size: 13px;
}`,
    javascript: `document.getElementById('dl-year').textContent = new Date().getFullYear();`,
    react: `import './SimpleFooter.css';

const COLUMNS = {
  Product: ['Features', 'Pricing', 'Changelog'],
  Company: ['About', 'Careers', 'Contact'],
};

export default function SimpleFooter({ brand = 'Acme', tagline = 'Tools for teams who care about craft.' }) {
  return (
    <footer className="dl-footer">
      <div className="dl-footer__brand">
        <strong>{brand}</strong>
        <p>{tagline}</p>
      </div>
      {Object.entries(COLUMNS).map(([title, links]) => (
        <nav key={title} className="dl-footer__col" aria-label={title}>
          <h4>{title}</h4>
          {links.map((label) => (
            <a key={label} href="#">{label}</a>
          ))}
        </nav>
      ))}
      <p className="dl-footer__legal">
        &copy; {new Date().getFullYear()} {brand} Inc. All rights reserved.
      </p>
    </footer>
  );
}`,
  },
};
