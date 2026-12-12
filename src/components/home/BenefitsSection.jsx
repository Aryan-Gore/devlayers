import Icon from '../common/Icon';
import './BenefitsSection.css';

const BENEFITS = [
  { icon: 'copy', title: 'Copy, paste, ship', text: 'Every component ships as clean, commented source you can drop straight into your project.' },
  { icon: 'code', title: 'Real framework code', text: 'HTML, CSS, JavaScript and React each get their own implementation, never renamed markup.' },
  { icon: 'shield', title: 'Safe previews', text: 'Previews run in sandboxed iframes, so community code never touches the app or your data.' },
  { icon: 'sliders', title: 'Easy to customize', text: 'Colors, radius, spacing and speed are CSS variables you can tweak without rewriting rules.' },
  { icon: 'zap', title: 'Light and fast', text: 'No heavy runtime or UI kit. Components are small, accessible and dependency-free.' },
  { icon: 'users', title: 'Built with the community', text: 'Submit your own components, get them reviewed and share them with developers everywhere.' },
];

export default function BenefitsSection() {
  return (
    <section id="benefits" className="section" aria-labelledby="benefits-title">
      <div className="container">
        <header className="section__header section__header--center">
          <div>
            <p className="section__eyebrow">Why DevLayers</p>
            <h2 id="benefits-title" className="section__title">Made for developers who ship</h2>
            <p className="section__desc">Less boilerplate, fewer surprises, more time on the parts that are unique to your product.</p>
          </div>
        </header>

        <ul className="benefits__grid">
          {BENEFITS.map((benefit) => (
            <li key={benefit.title} className="benefit">
              <span className="benefit__icon"><Icon name={benefit.icon} size={22} /></span>
              <h3 className="benefit__title">{benefit.title}</h3>
              <p className="benefit__text">{benefit.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
