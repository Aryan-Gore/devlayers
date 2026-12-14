const label = document.querySelector('.dl-live__text');
const states = ['Live now', 'Streaming', 'Connected'];
let index = 0;

setInterval(() => {
  index = (index + 1) % states.length;
  label.textContent = states[index];
}, 2200);
