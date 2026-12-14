const button = document.querySelector('.dl-profile__follow');
const followers = document.getElementById('dl-followers');
const base = 1204;

button.addEventListener('click', () => {
  const following = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(following));
  button.textContent = following ? 'Following' : 'Follow';
  followers.textContent = (following ? base + 1 : base).toLocaleString('en-US');
});
