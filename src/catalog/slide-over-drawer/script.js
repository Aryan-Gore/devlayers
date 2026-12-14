const openButton = document.querySelector('.dl-dr-open');
const overlay = document.querySelector('.dl-dr-overlay');
const drawer = overlay.querySelector('.dl-dr');
const closeButton = overlay.querySelector('.dl-dr__close');

function focusable() {
  return Array.from(drawer.querySelectorAll('button, input, [href]')).filter((el) => !el.disabled);
}

function open() {
  overlay.hidden = false;
  closeButton.focus();
}

function close() {
  overlay.hidden = true;
  openButton.focus();
}

openButton.addEventListener('click', open);
closeButton.addEventListener('click', close);
overlay.querySelector('.dl-dr__apply').addEventListener('click', close);

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) close();
});

document.addEventListener('keydown', (event) => {
  if (overlay.hidden) return;

  if (event.key === 'Escape') {
    close();
    return;
  }

  // Keep Tab focus inside the drawer while it is open.
  if (event.key === 'Tab') {
    const items = focusable();
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});
