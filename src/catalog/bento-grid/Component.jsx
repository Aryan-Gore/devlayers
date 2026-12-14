import './BentoGrid.css';

const TILES = [
  { tag: 'Analytics', title: 'Understand every release', text: 'Track adoption and performance without leaving your editor.', variant: 'wide' },
  { tag: 'Speed', title: 'Instant builds', text: 'Incremental by default.' },
  { tag: 'Security', title: 'Safe by design', text: 'Least-privilege access.' },
  { tag: 'Teams', title: 'Built to collaborate', text: 'Share, review and ship together.', variant: 'accent' },
];

export default function BentoGrid({ tiles = TILES }) {
  return (
    <section className="dl-bento" aria-label="Product highlights">
      {tiles.map((tile) => (
        <article
          key={tile.title}
          className={'dl-bento__tile' + (tile.variant ? ' dl-bento__tile--' + tile.variant : '')}
        >
          <span className="dl-bento__tag">{tile.tag}</span>
          <h3>{tile.title}</h3>
          <p>{tile.text}</p>
        </article>
      ))}
    </section>
  );
}
