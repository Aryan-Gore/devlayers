const shell = document.querySelector('.dl-shell');
const toggle = shell.querySelector('.dl-shell__toggle');

toggle.addEventListener('click', () => {
  const collapsed = shell.classList.toggle('is-collapsed');
  toggle.setAttribute('aria-expanded', String(!collapsed));
});
