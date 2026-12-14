import './StatCards.css';

function Sparkline({ points, down }) {
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const step = 100 / (points.length - 1);
  const path = points
    .map((value, index) => index * step + ',' + (26 - ((value - min) / range) * 24))
    .join(' ');

  return (
    <svg className={'dl-stat__spark' + (down ? ' is-down' : '')} viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={path} />
    </svg>
  );
}

export function StatCard({ label, value, change, points }) {
  const down = change < 0;
  return (
    <article className="dl-stat">
      <p className="dl-stat__label">{label}</p>
      <p className="dl-stat__value">{value}</p>
      <p className={'dl-stat__trend ' + (down ? 'is-down' : 'is-up')}>
        {down ? '\u25BC' : '\u25B2'} {Math.abs(change)}% vs last month
      </p>
      <Sparkline points={points} down={down} />
    </article>
  );
}

export default function StatCards() {
  return (
    <div className="dl-stats">
      <StatCard label="Revenue" value="$48,290" change={12.4} points={[4, 6, 5, 9, 8, 12, 15]} />
      <StatCard label="Active users" value="2,184" change={-3.1} points={[14, 12, 13, 9, 10, 6, 4]} />
    </div>
  );
}
