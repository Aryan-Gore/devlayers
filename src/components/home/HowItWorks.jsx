import Icon from '../common/Icon';
import './HowItWorks.css';

const STEPS = [
  { icon: 'search', title: 'Find', text: 'Search the library or filter by category, framework and tag.' },
  { icon: 'eye', title: 'Preview', text: 'See every component running live before you commit to it.' },
  { icon: 'code', title: 'Copy', text: 'Pick HTML, CSS, JavaScript or React and copy exactly that code.' },
];

export default function HowItWorks() {
  return (
    <section className="section" aria-labelledby="how-title">
      <div className="container">
        <header className="section__header section__header--center">
          <div>
            <p className="section__eyebrow">How it works</p>
            <h2 id="how-title" className="section__title">From idea to code in three steps</h2>
          </div>
        </header>
        <ol className="how">
          {STEPS.map((step, index) => (
            <li key={step.title} className="how__step">
              <span className="how__icon"><Icon name={step.icon} size={22} /></span>
              <h3 className="how__title"><span>{index + 1}.</span> {step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
