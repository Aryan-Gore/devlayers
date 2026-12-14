const input = document.querySelector('.dl-float__input');
const message = document.querySelector('.dl-float__msg');
const HINT = "We'll never share your email.";

function validate() {
  const value = input.value.trim();
  const valid = /^[^ @]+@[^ @]+[.][^ @]{2,}$/.test(value);

  if (!value) {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('data-valid');
    message.textContent = HINT;
    return;
  }

  input.setAttribute('aria-invalid', String(!valid));
  input.dataset.valid = String(valid);
  message.textContent = valid ? 'Looks good ✓' : 'Enter a valid email address.';
}

input.addEventListener('blur', validate);
input.addEventListener('input', () => {
  if (input.getAttribute('aria-invalid') === 'true') validate();
});
