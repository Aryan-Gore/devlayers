export default {
  id: 'pulse-indicator',
  name: 'Pulse Indicator',
  description: 'A live status badge with a soft pulsing ring and an entrance fade.',
  category: 'Animations',
  frameworks: ['HTML', 'React'],
  tags: ['animation', 'pulse', 'status', 'live'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-10-14',
  featured: false,
  stats: { likes: 530, copies: 1980 },
  dependencies: ['react'],
  docs: 'Tune --dl-speed for pulse tempo and --dl-color for the status color. The animation stops automatically when the user prefers reduced motion.',
  code: {
    html: `<div class="dl-live" role="status">
  <span class="dl-live__dot" aria-hidden="true"></span>
  <span class="dl-live__text">Live now</span>
</div>`,
    css: `.dl-live {
  --dl-color: #E11D48;
  --dl-speed: 1.6s;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  padding: 10px 18px;
  border: 1px solid #FECDD3;
  border-radius: 999px;
  background: #FFF1F2;
  color: #BE123C;
  font-weight: 700;
  animation: dl-in 500ms ease both;
}

.dl-live__dot {
  position: relative;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--dl-color);
}

.dl-live__dot::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: var(--dl-color);
  animation: dl-pulse var(--dl-speed) ease-out infinite;
}

@keyframes dl-pulse {
  0% { transform: scale(1); opacity: 0.7; }
  100% { transform: scale(3.2); opacity: 0; }
}

@keyframes dl-in {
  from { opacity: 0; transform: translateY(8px); }
}

@media (prefers-reduced-motion: reduce) {
  .dl-live, .dl-live__dot::after { animation: none; }
}`,
    javascript: `const label = document.querySelector('.dl-live__text');
const states = ['Live now', 'Streaming', 'Connected'];
let index = 0;

setInterval(() => {
  index = (index + 1) % states.length;
  label.textContent = states[index];
}, 2200);`,
    react: `import { useEffect, useState } from 'react';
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
}`,
  },
};
