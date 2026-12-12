export default {
  id: 'centered-hero',
  name: 'Centered Hero',
  description: 'A focused landing hero with badge, headline, supporting text and two actions.',
  category: 'Hero Sections',
  frameworks: ['HTML', 'React'],
  tags: ['hero', 'landing', 'headline', 'cta'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-02',
  featured: false,
  stats: { likes: 1456, copies: 5830 },
  dependencies: ['react'],
  docs: 'Headline size scales with clamp() so it stays readable from phone to desktop. Swap the two buttons for your own primary and secondary actions.',
  code: {
    html: `<section class="dl-hero">
  <span class="dl-hero__badge">New &middot; Version 2.0</span>
  <h1 class="dl-hero__title">Design systems, <em>without the drag.</em></h1>
  <p class="dl-hero__text">Ship consistent interfaces with a component library your whole team can reuse.</p>
  <div class="dl-hero__actions">
    <a class="dl-hero__primary" href="#">Get started</a>
    <a class="dl-hero__secondary" href="#">Read the docs</a>
  </div>
</section>`,
    css: `.dl-hero {
  max-width: 620px;
  text-align: center;
}

.dl-hero__badge {
  display: inline-block;
  padding: 4px 14px;
  border: 1px solid #FECDD3;
  border-radius: 999px;
  background: #FFF1F2;
  color: #BE123C;
  font-size: 12px;
  font-weight: 700;
}

.dl-hero__title {
  margin: 18px 0 14px;
  font-size: clamp(28px, 5vw, 44px);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.dl-hero__title em {
  color: #E11D48;
  font-style: normal;
}

.dl-hero__text {
  margin: 0 auto 26px;
  max-width: 46ch;
  color: #4B5563;
  font-size: 17px;
}

.dl-hero__actions {
  display: flex;
  justify-content: center;
  gap: 12px;
}

.dl-hero__primary,
.dl-hero__secondary {
  padding: 12px 22px;
  border-radius: 10px;
  font-weight: 600;
  text-decoration: none;
  transition: background 160ms ease;
}

.dl-hero__primary {
  background: #E11D48;
  color: #fff;
}

.dl-hero__primary:hover {
  background: #BE123C;
}

.dl-hero__secondary {
  border: 1px solid #D1D5DB;
  background: #fff;
  color: #111827;
}

.dl-hero__secondary:hover {
  background: #F3F4F6;
}`,
    javascript: '',
    react: `import './CenteredHero.css';

export default function CenteredHero({ badge, title, highlight, text, primary, secondary }) {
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
// />`,
  },
};
