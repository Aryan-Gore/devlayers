const button = document.querySelector('.dl-lbtn');
const label = button.querySelector('.dl-lbtn__label');
const status = document.querySelector('.dl-lbtn__status');

function setState(state) {
  button.classList.toggle('is-loading', state === 'loading');
  button.classList.toggle('is-done', state === 'done');
  button.disabled = state === 'loading';
  button.setAttribute('aria-busy', String(state === 'loading'));

  const text = { idle: 'Save changes', loading: 'Saving…', done: 'Saved' }[state];
  label.textContent = text;
  status.textContent = state === 'idle' ? '' : text;
}

button.addEventListener('click', () => {
  setState('loading');
  setTimeout(() => {
    setState('done');
    setTimeout(() => setState('idle'), 1400);
  }, 1500);
});
