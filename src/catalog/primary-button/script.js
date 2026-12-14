const button = document.querySelector('.dl-btn');

button.addEventListener('click', () => {
  button.textContent = 'Done!';
  setTimeout(() => {
    button.textContent = 'Get started';
  }, 1200);
});
