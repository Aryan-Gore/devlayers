const area = document.querySelector('.dl-spot');

area.addEventListener('pointermove', (event) => {
  const rect = area.getBoundingClientRect();
  area.style.setProperty('--dl-spot-x', event.clientX - rect.left + 'px');
  area.style.setProperty('--dl-spot-y', event.clientY - rect.top + 'px');
});

area.addEventListener('pointerleave', () => {
  area.style.setProperty('--dl-spot-x', '-200px');
  area.style.setProperty('--dl-spot-y', '-200px');
});
