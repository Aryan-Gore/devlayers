import './BarChart.css';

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
}
