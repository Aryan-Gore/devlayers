export default {
  id: 'grid-background',
  name: 'Fading Grid Background',
  description: 'A subtle line grid that fades toward the edges, built with CSS only.',
  category: 'Background Effects',
  frameworks: ['HTML', 'React'],
  tags: ['background', 'grid', 'pattern', 'hero'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-10',
  featured: true,
  stats: { likes: 873, copies: 2610 },
  dependencies: ['react'],
  docs: 'Place content inside .dl-grid. Grid size and line color are CSS variables; the mask-image softens the edges so the pattern never competes with content.',
  code: {
    html: `<section class="dl-grid">
  <div class="dl-grid__content">
    <h3>Ship interfaces faster</h3>
    <p>A quiet background that keeps focus on your content.</p>
  </div>
</section>`,
    css: `.dl-grid {
  --dl-grid-size: 36px;
  --dl-grid-line: rgba(225, 29, 72, 0.14);
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  max-width: 640px;
  height: 320px;
  overflow: hidden;
  border: 1px solid #E5E7EB;
  border-radius: 18px;
  background: #fff;
}

.dl-grid::before {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(var(--dl-grid-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--dl-grid-line) 1px, transparent 1px);
  background-size: var(--dl-grid-size) var(--dl-grid-size);
  -webkit-mask-image: radial-gradient(ellipse 70% 70% at 50% 50%, #000 30%, transparent 100%);
  mask-image: radial-gradient(ellipse 70% 70% at 50% 50%, #000 30%, transparent 100%);
}

.dl-grid__content {
  position: relative;
  padding: 0 24px;
  text-align: center;
}

.dl-grid__content h3 {
  margin: 0 0 8px;
  font-size: 28px;
  letter-spacing: -0.02em;
}

.dl-grid__content p {
  margin: 0;
  color: #4B5563;
}`,
    javascript: '',
    react: `import './GridBackground.css';

export default function GridBackground({ title, children }) {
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
// <GridBackground title="Ship interfaces faster">A quiet background that keeps focus on content.</GridBackground>`,
  },
};
