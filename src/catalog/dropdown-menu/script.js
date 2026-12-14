const root = document.querySelector('.dl-dd');
const trigger = root.querySelector('.dl-dd__trigger');
const menu = root.querySelector('.dl-dd__menu');

function setOpen(open) {
  menu.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (open) menu.querySelector('button').focus();
}

trigger.addEventListener('click', () => {
  setOpen(menu.hidden);
});

menu.addEventListener('click', (event) => {
  const item = event.target.closest('button');
  if (!item) return;
  trigger.firstChild.textContent = item.textContent + ' ';
  setOpen(false);
  trigger.focus();
});

document.addEventListener('click', (event) => {
  if (!root.contains(event.target)) setOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !menu.hidden) {
    setOpen(false);
    trigger.focus();
  }
});
