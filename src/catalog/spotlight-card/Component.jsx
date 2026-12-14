import { useRef } from 'react';
import './SpotlightBackground.css';

const TILES = [
  { title: 'Fast', text: 'Ships only the code you use.' },
  { title: 'Accessible', text: 'Keyboard and screen reader ready.' },
  { title: 'Themeable', text: 'Every color is a CSS variable.' },
];

export default function SpotlightBackground({ tiles = TILES }) {
  const areaRef = useRef(null);

  const move = (event) => {
    const area = areaRef.current;
    const rect = area.getBoundingClientRect();
    area.style.setProperty('--dl-spot-x', event.clientX - rect.left + 'px');
    area.style.setProperty('--dl-spot-y', event.clientY - rect.top + 'px');
  };

  const leave = () => {
    areaRef.current.style.setProperty('--dl-spot-x', '-200px');
    areaRef.current.style.setProperty('--dl-spot-y', '-200px');
  };

  return (
    <section ref={areaRef} className="dl-spot" aria-label="Features" onPointerMove={move} onPointerLeave={leave}>
      {tiles.map((tile) => (
        <article key={tile.title} className="dl-spot__tile">
          <h3>{tile.title}</h3>
          <p>{tile.text}</p>
        </article>
      ))}
    </section>
  );
}
