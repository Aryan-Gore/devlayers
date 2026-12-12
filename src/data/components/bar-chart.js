export default {
  id: 'bar-chart',
  name: 'Animated Bar Chart',
  description: 'A dependency-free bar chart rendered from data with hover values.',
  category: 'Charts',
  frameworks: ['HTML', 'React'],
  tags: ['chart', 'bar', 'data', 'visualization'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-12-11',
  featured: false,
  stats: { likes: 701, copies: 2105 },
  dependencies: ['react'],
  docs: 'Pass an array of { label, value }. Bars scale to the largest value and animate in on load. The chart carries an accessible summary via role="img" and aria-label.',
  code: {
    html: `<figure class="dl-chart" role="img" aria-label="Monthly signups, growing from 120 in June to 340 in November">
  <div class="dl-chart__bars" id="dl-bars"></div>
  <figcaption>Monthly signups</figcaption>
</figure>`,
    css: `.dl-chart {
  width: 420px;
  margin: 0;
  padding: 24px;
  border: 1px solid #E5E7EB;
  border-radius: 16px;
  background: #fff;
}

.dl-chart__bars {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  height: 180px;
}

.dl-bar {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  height: 100%;
  text-align: center;
}

.dl-bar__fill {
  width: 100%;
  border-radius: 8px 8px 0 0;
  background: #FECDD3;
  transform-origin: bottom;
  animation: dl-grow 700ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
  transition: background 160ms ease;
}

.dl-bar:hover .dl-bar__fill {
  background: #E11D48;
}

.dl-bar__value {
  margin-bottom: 4px;
  color: #BE123C;
  font-size: 12px;
  font-weight: 700;
  opacity: 0;
  transition: opacity 160ms ease;
}

.dl-bar:hover .dl-bar__value {
  opacity: 1;
}

.dl-bar__label {
  margin-top: 8px;
  color: #6B7280;
  font-size: 12px;
}

.dl-chart figcaption {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #F3F4F6;
  color: #374151;
  font-size: 13px;
  font-weight: 600;
}

@keyframes dl-grow {
  from { transform: scaleY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .dl-bar__fill { animation: none; }
}`,
    javascript: `const data = [
  { label: 'Jun', value: 120 },
  { label: 'Jul', value: 180 },
  { label: 'Aug', value: 150 },
  { label: 'Sep', value: 240 },
  { label: 'Oct', value: 290 },
  { label: 'Nov', value: 340 },
];

const container = document.getElementById('dl-bars');
const max = Math.max(...data.map((item) => item.value));

data.forEach((item, index) => {
  const bar = document.createElement('div');
  bar.className = 'dl-bar';

  const value = document.createElement('span');
  value.className = 'dl-bar__value';
  value.textContent = item.value;

  const fill = document.createElement('div');
  fill.className = 'dl-bar__fill';
  fill.style.height = (item.value / max) * 78 + '%';
  fill.style.animationDelay = index * 70 + 'ms';

  const label = document.createElement('span');
  label.className = 'dl-bar__label';
  label.textContent = item.label;

  bar.append(value, fill, label);
  container.appendChild(bar);
});`,
    react: `import './BarChart.css';

const DEFAULT_DATA = [
  { label: 'Jun', value: 120 },
  { label: 'Jul', value: 180 },
  { label: 'Aug', value: 150 },
  { label: 'Sep', value: 240 },
  { label: 'Oct', value: 290 },
  { label: 'Nov', value: 340 },
];

export default function BarChart({ data = DEFAULT_DATA, title = 'Monthly signups' }) {
  const max = Math.max(...data.map((item) => item.value));
  const first = data[0];
  const last = data[data.length - 1];

  return (
    <figure
      className="dl-chart"
      role="img"
      aria-label={title + ', from ' + first.value + ' in ' + first.label + ' to ' + last.value + ' in ' + last.label}
    >
      <div className="dl-chart__bars">
        {data.map((item, index) => (
          <div className="dl-bar" key={item.label}>
            <span className="dl-bar__value">{item.value}</span>
            <div
              className="dl-bar__fill"
              style={{ height: (item.value / max) * 78 + '%', animationDelay: index * 70 + 'ms' }}
            />
            <span className="dl-bar__label">{item.label}</span>
          </div>
        ))}
      </div>
      <figcaption>{title}</figcaption>
    </figure>
  );
}`,
  },
};
