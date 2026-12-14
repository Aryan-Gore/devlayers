const input = document.querySelector('.dl-switch__input');
const state = document.querySelector('.dl-switch__text strong');

input.addEventListener('change', () => {
  state.textContent = input.checked ? 'On' : 'Off';
});
