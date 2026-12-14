import './GridBackground.css';

export default function GridBackground({
  title = 'Ship interfaces faster',
  children = 'A quiet background that keeps focus on your content.',
}) {
  return (
    <section className="dl-grid">
      <div className="dl-grid__content">
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </section>
  );
}

// Usage:
// <GridBackground title="Ship interfaces faster">A quiet background that keeps focus on content.</GridBackground>
