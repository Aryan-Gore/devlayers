const CIRCUMFERENCE = 2 * Math.PI * 52;

const svg = document.querySelector('.dl-ring__svg');
const bar = document.querySelector('.dl-ring__bar');
const value = document.querySelector('.dl-ring__value strong');
const input = document.querySelector('.dl-ring__control input');

function render(percent) {
  bar.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - percent / 100));
  value.textContent = percent + '%';
  svg.setAttribute('aria-label', 'Storage used: ' + percent + ' percent');
}

input.addEventListener('input', () => render(Number(input.value)));

// Start empty, then animate to the initial value.
requestAnimationFrame(() => render(Number(input.value)));
