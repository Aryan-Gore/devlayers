const group = document.querySelector('.dl-seg');
const output = document.querySelector('.dl-seg__out');

group.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;

  group.querySelectorAll('button').forEach((item) => {
    item.setAttribute('aria-pressed', String(item === button));
  });
  output.textContent = 'Showing: ' + button.textContent;
});
