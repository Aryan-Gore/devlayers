const target = document.querySelector('.dl-type__text');
const phrases = ['fast interfaces', 'accessible forms', 'delightful products'];
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let phrase = 0;
let length = 0;
let deleting = false;

function tick() {
  const text = phrases[phrase];
  length += deleting ? -1 : 1;
  target.textContent = text.slice(0, length);

  let delay = deleting ? 40 : 85;
  if (!deleting && length === text.length) {
    deleting = true;
    delay = 1400;
  } else if (deleting && length === 0) {
    deleting = false;
    phrase = (phrase + 1) % phrases.length;
    delay = 400;
  }
  setTimeout(tick, delay);
}

if (reduceMotion) {
  target.textContent = phrases[0];
} else {
  tick();
}
