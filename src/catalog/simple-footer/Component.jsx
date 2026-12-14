import './SimpleFooter.css';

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
}
