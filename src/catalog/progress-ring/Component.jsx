import { useEffect, useState } from 'react';
import './ProgressRing.css';

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ProgressRing({ initial = 72, label = 'Storage used' }) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);

  // Start empty, then animate to the initial value.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const shown = ready ? value : 0;

  return (
    <figure className="dl-ring">
      <svg className="dl-ring__svg" viewBox="0 0 120 120" role="img" aria-label={label + ': ' + value + ' percent'}>
        <circle className="dl-ring__track" cx="60" cy="60" r={RADIUS} />
        <circle
          className="dl-ring__bar"
          cx="60"
          cy="60"
          r={RADIUS}
          style={{ strokeDashoffset: CIRCUMFERENCE * (1 - shown / 100) }}
        />
      </svg>
      <figcaption className="dl-ring__value">
        <strong>{value}%</strong>
        <span>{label}</span>
      </figcaption>
      <label className="dl-ring__control">
        Adjust value
        <input type="range" min="0" max="100" value={value} onChange={(event) => setValue(Number(event.target.value))} />
      </label>
    </figure>
  );
}
