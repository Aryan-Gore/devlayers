const openButton = document.querySelector('.dl-open');
const overlay = document.querySelector('.dl-overlay');
const cancel = document.querySelector('.dl-cancel');
const confirmButton = document.querySelector('.dl-confirm');

function openModal() {
  overlay.hidden = false;
  cancel.focus();
}

function closeModal() {
  overlay.hidden = true;
  openButton.focus();
}

openButton.addEventListener('click', openModal);
cancel.addEventListener('click', closeModal);

confirmButton.addEventListener('click', () => {
  closeModal();
  openButton.textContent = 'Deleted ✓';
});

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !overlay.hidden) closeModal();
});
