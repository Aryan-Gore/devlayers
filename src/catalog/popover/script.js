const root = document.querySelector('.dl-pop');
const trigger = root.querySelector('.dl-pop__trigger');
const panel = root.querySelector('.dl-pop__panel');

function setOpen(open) {
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
}

trigger.addEventListener('click', () => setOpen(panel.hidden));

document.addEventListener('click', (event) => {
  if (!root.contains(event.target)) setOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !panel.hidden) {
    setOpen(false);
    trigger.focus();
  }
});
