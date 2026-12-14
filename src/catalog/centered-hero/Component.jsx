import './CenteredHero.css';

export default function CenteredHero({
  badge = 'New \u00b7 Version 2.0',
  title = 'Design systems,',
  highlight = 'without the drag.',
  text = 'Ship consistent interfaces with a component library your whole team can reuse.',
  primary = { label: 'Get started', href: '#' },
  secondary = { label: 'Read the docs', href: '#' },
}) {
  return (
    <section className="dl-hero">
      {badge && <span className="dl-hero__badge">{badge}</span>}
      <h1 className="dl-hero__title">
        {title} <em>{highlight}</em>
      </h1>
      <p className="dl-hero__text">{text}</p>
      <div className="dl-hero__actions">
        <a className="dl-hero__primary" href={primary.href}>{primary.label}</a>
        <a className="dl-hero__secondary" href={secondary.href}>{secondary.label}</a>
      </div>
    </section>
  );
}

// Usage:
// <CenteredHero
//   badge="New - Version 2.0"
//   title="Design systems,"
//   highlight="without the drag."
//   text="Ship consistent interfaces with a component library your whole team can reuse."
//   primary={{ label: 'Get started', href: '/start' }}
//   secondary={{ label: 'Read the docs', href: '/docs' }}
// />
