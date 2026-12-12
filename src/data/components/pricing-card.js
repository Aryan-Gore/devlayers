export default {
  id: 'pricing-card',
  name: 'Pricing Card',
  description: 'A clean plan card with price, feature list and a call to action.',
  category: 'Cards',
  frameworks: ['HTML', 'React'],
  tags: ['card', 'pricing', 'plan', 'saas'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-11-18',
  featured: true,
  stats: { likes: 962, copies: 3340 },
  dependencies: ['react'],
  docs: 'Use one card per plan. The highlighted tag and button use the accent color variable, so one edit re-themes every plan.',
  code: {
    html: `<article class="dl-card">
  <span class="dl-card__tag">Pro</span>
  <h3 class="dl-card__price">$24<span>/month</span></h3>
  <p class="dl-card__text">Everything you need to ship production UI.</p>
  <ul class="dl-card__list">
    <li>Unlimited projects</li>
    <li>Team sharing</li>
    <li>Priority support</li>
  </ul>
  <button class="dl-card__btn" type="button">Choose plan</button>
</article>`,
    css: `.dl-card {
  --dl-accent: #E11D48;
  width: 300px;
  padding: 28px;
  border: 1px solid #E5E7EB;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(17, 24, 39, 0.06);
  transition: transform 200ms ease, box-shadow 200ms ease;
}

.dl-card:hover {
  transform: translateY(-3px);
  box-shadow: 0 16px 36px rgba(17, 24, 39, 0.1);
}

.dl-card__tag {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 999px;
  background: #FFF1F2;
  color: var(--dl-accent);
  font-size: 12px;
  font-weight: 700;
}

.dl-card__price {
  margin: 14px 0 6px;
  font-size: 40px;
  letter-spacing: -0.02em;
}

.dl-card__price span {
  font-size: 15px;
  font-weight: 500;
  color: #6B7280;
}

.dl-card__text {
  margin: 0 0 18px;
  color: #4B5563;
  font-size: 14px;
}

.dl-card__list {
  margin: 0 0 24px;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 10px;
  font-size: 14px;
  color: #374151;
}

.dl-card__list li::before {
  content: '\\2713';
  margin-right: 10px;
  color: var(--dl-accent);
  font-weight: 700;
}

.dl-card__btn {
  width: 100%;
  padding: 12px;
  border: 0;
  border-radius: 10px;
  background: var(--dl-accent);
  color: #fff;
  font-weight: 600;
  cursor: pointer;
  transition: background 160ms ease;
}

.dl-card__btn:hover {
  background: #BE123C;
}`,
    javascript: `document.querySelector('.dl-card__btn').addEventListener('click', (event) => {
  event.currentTarget.textContent = 'Selected ✓';
});`,
    react: `import './PricingCard.css';

export default function PricingCard({ plan = 'Pro', price = 24, features = [], onSelect }) {
  return (
    <article className="dl-card">
      <span className="dl-card__tag">{plan}</span>
      <h3 className="dl-card__price">
        \${price}
        <span>/month</span>
      </h3>
      <p className="dl-card__text">Everything you need to ship production UI.</p>
      <ul className="dl-card__list">
        {features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
      <button type="button" className="dl-card__btn" onClick={() => onSelect?.(plan)}>
        Choose plan
      </button>
    </article>
  );
}

// Usage:
// <PricingCard plan="Pro" price={24} features={['Unlimited projects', 'Team sharing']} />`,
  },
};
