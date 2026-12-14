const root = document.querySelector('.dl-acc');
const buttons = Array.from(root.querySelectorAll('.dl-acc__btn'));

function setOpen(button, open) {
  const panel = document.getElementById(button.getAttribute('aria-controls'));
  button.setAttribute('aria-expanded', String(open));
  panel.classList.toggle('is-open', open);
}

root.addEventListener('click', (event) => {
  const button = event.target.closest('.dl-acc__btn');
  if (!button) return;

  const willOpen = button.getAttribute('aria-expanded') !== 'true';
  // Single-open: close every other section first.
  buttons.forEach((item) => setOpen(item, false));
  setOpen(button, willOpen);
});
