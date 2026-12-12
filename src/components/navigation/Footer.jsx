import { Link } from 'react-router-dom';
import Logo from '../common/Logo';
import Icon from '../common/Icon';
import { FOOTER_LINKS, SOCIAL_LINKS } from '../../data/site';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Logo light />
          <p className="footer__tagline">Build faster. Code smarter.</p>
          <p className="footer__about">
            A community-driven library of reusable UI components. Preview, customize, copy and share.
          </p>
          <ul className="footer__social">
            {SOCIAL_LINKS.map((social) => (
              <li key={social.label}>
                <a href={social.href} target="_blank" rel="noopener noreferrer" aria-label={social.label}>
                  <Icon name={social.icon} size={18} />
                </a>
              </li>
            ))}
          </ul>
        </div>

        {Object.entries(FOOTER_LINKS).map(([title, links]) => (
          <nav key={title} className="footer__col" aria-label={title}>
            <h2 className="footer__heading">{title}</h2>
            <ul>
              {links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="footer__bottom">
        <div className="container footer__legal">
          <p>&copy; {new Date().getFullYear()} DevLayers. All rights reserved.</p>
          <p>Components are released under their listed licenses.</p>
        </div>
      </div>
    </footer>
  );
}
