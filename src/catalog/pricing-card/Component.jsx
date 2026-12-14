import './PricingCard.css';

export default function PricingCard({ plan = 'Pro', price = 24, features = ['Unlimited projects', 'Team sharing', 'Priority support'], onSelect }) {
  return (
    <article className="dl-card">
      <span className="dl-card__tag">{plan}</span>
      <h3 className="dl-card__price">
        ${price}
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
// <PricingCard plan="Pro" price={24} features={['Unlimited projects', 'Team sharing']} />
