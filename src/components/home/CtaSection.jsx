import { Link } from 'react-router-dom';
import NewsletterForm from '../forms/NewsletterForm';
import Icon from '../common/Icon';
import './CtaSection.css';

export default function CtaSection() {
  return (
    <section id="join" className="section" aria-labelledby="cta-title">
      <div className="container">
        <div className="cta">
          <div className="cta__col">
            <h2 id="cta-title" className="cta__title">Got a component worth sharing?</h2>
            <p className="cta__text">
              Submit it to DevLayers. Every submission is reviewed before it goes live, and your code is
              always previewed in a sandbox.
            </p>
            <Link to="/submit" className="btn btn--primary btn--lg">
              <Icon name="upload" size={18} />
              Submit a component
            </Link>
          </div>

          <div className="cta__col cta__col--form">
            <h3 className="cta__sub">Get new components in your inbox</h3>
            <p className="cta__text">One short email a week. No spam, unsubscribe anytime.</p>
            <NewsletterForm />
          </div>
        </div>
      </div>
    </section>
  );
}
