export default {
  id: 'stat-cards',
  name: 'Stat Cards',
  description: 'KPI cards with a value, trend indicator and inline sparkline.',
  category: 'Dashboard Components',
  frameworks: ['HTML', 'React'],
  tags: ['dashboard', 'kpi', 'stats', 'metrics'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-11-29',
  featured: false,
  stats: { likes: 1018, copies: 3760 },
  dependencies: ['react'],
  docs: 'Each card is plain markup plus an inline SVG sparkline, so there is no chart library to install. Trend color flips between up and down with a modifier class.',
  code: {
    html: `<div class="dl-stats">
  <article class="dl-stat">
    <p class="dl-stat__label">Revenue</p>
    <p class="dl-stat__value">$48,290</p>
    <p class="dl-stat__trend is-up">&#9650; 12.4% vs last month</p>
    <svg class="dl-stat__spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="0,22 15,18 30,20 45,12 60,14 75,7 100,3" />
    </svg>
  </article>

  <article class="dl-stat">
    <p class="dl-stat__label">Active users</p>
    <p class="dl-stat__value">2,184</p>
    <p class="dl-stat__trend is-down">&#9660; 3.1% vs last month</p>
    <svg class="dl-stat__spark is-down" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="0,6 15,9 30,8 45,14 60,13 75,19 100,22" />
    </svg>
  </article>
</div>`,
    css: `.dl-stats {
  display: flex;
  gap: 20px;
}

.dl-stat {
  width: 250px;
  padding: 22px;
  border: 1px solid #E5E7EB;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 4px 14px rgba(17, 24, 39, 0.05);
}

.dl-stat p {
  margin: 0;
}

.dl-stat__label {
  color: #6B7280;
  font-size: 13px;
  font-weight: 600;
}

.dl-stat__value {
  margin-top: 6px !important;
  font-size: 32px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.dl-stat__trend {
  margin-top: 4px !important;
  font-size: 12px;
  font-weight: 600;
}

.dl-stat__trend.is-up { color: #15803D; }
.dl-stat__trend.is-down { color: #BE123C; }

.dl-stat__spark {
  width: 100%;
  height: 44px;
  margin-top: 14px;
}

.dl-stat__spark polyline {
  fill: none;
  stroke: #15803D;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}

.dl-stat__spark.is-down polyline {
  stroke: #E11D48;
}`,
    javascript: '',
    react: `import './StatCards.css';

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
        {down ? '\\u25BC' : '\\u25B2'} {Math.abs(change)}% vs last month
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
}`,
  },
};
