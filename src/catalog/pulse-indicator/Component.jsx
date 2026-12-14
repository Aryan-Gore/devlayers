import { useEffect, useState } from 'react';
import './PulseIndicator.css';

const STATES = ['Live now', 'Streaming', 'Connected'];

export default function PulseIndicator({ labels = STATES, interval = 2200 }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setIndex((value) => (value + 1) % labels.length), interval);
    return () => clearInterval(timer);
  }, [labels.length, interval]);

  return (
    <div className="dl-live" role="status">
      <span className="dl-live__dot" aria-hidden="true" />
      <span className="dl-live__text">{labels[index]}</span>
    </div>
  );
}
