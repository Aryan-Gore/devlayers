const data = [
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
});
