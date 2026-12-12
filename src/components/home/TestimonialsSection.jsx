import Icon from '../common/Icon';
import './TestimonialsSection.css';

/** SAMPLE CONTENT: replace with real developer feedback before launch. */
const TESTIMONIALS = [
  { quote: 'I found a sortable table, tweaked the colors and had it in my dashboard in ten minutes.', name: 'Aarav Mehta', role: 'Frontend Developer' },
  { quote: 'The React and HTML versions are genuinely different code, written properly. That is rare.', name: 'Sofia Ramirez', role: 'UI Engineer' },
  { quote: 'Sandboxed previews mean I can try community components without worrying about what they run.', name: 'Daniel Okafor', role: 'Full-stack Developer' },
];

function initials(name) {
  return name.split(' ').map((part) => part[0]).join('');
}

export default function TestimonialsSection() {
  return (
    <section id="testimonials" className="section section--subtle" aria-labelledby="testimonials-title">
      <div className="container">
        <header className="section__header section__header--center">
          <div>
            <p className="section__eyebrow">Loved by developers</p>
            <h2 id="testimonials-title" className="section__title">Less time building, more time shipping</h2>
          </div>
        </header>

        <ul className="testimonials__grid">
          {TESTIMONIALS.map((t) => (
            <li key={t.name}>
              <figure className="testimonial">
                <div className="testimonial__stars" role="img" aria-label="5 out of 5 stars">
                  {Array.from({ length: 5 }, (_, i) => (
                    <Icon key={i} name="star" size={18} />
                  ))}
                </div>
                <blockquote className="testimonial__quote">“{t.quote}”</blockquote>
                <figcaption className="testimonial__author">
                  <span className="testimonial__avatar" aria-hidden="true">{initials(t.name)}</span>
                  <span>
                    <strong>{t.name}</strong>
                    <span>{t.role}</span>
                  </span>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
