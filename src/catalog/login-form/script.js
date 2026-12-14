const form = document.querySelector('.dl-form');
const success = form.querySelector('.dl-form__success');

function validateEmail(value) {
  if (!value) return 'Email is required.';
  if (!/^[^ @]+@[^ @]+[.][^ @]{2,}$/.test(value)) return 'Enter a valid email address.';
  return '';
}

function validatePassword(value) {
  if (!value) return 'Password is required.';
  if (value.length < 8) return 'Use at least 8 characters.';
  return '';
}

const rules = { email: validateEmail, password: validatePassword };

function check(input) {
  const message = rules[input.name](input.value.trim());
  const error = form.querySelector('#' + input.name + '-error');
  error.textContent = message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}

form.addEventListener('input', (event) => {
  success.textContent = '';
  if (event.target.getAttribute('aria-invalid') === 'true') check(event.target);
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const inputs = Array.from(form.querySelectorAll('input'));
  const valid = inputs.map(check).every(Boolean);
  if (valid) {
    success.textContent = 'Signed in successfully ✓';
    form.reset();
  } else {
    inputs.find((input) => input.getAttribute('aria-invalid') === 'true').focus();
  }
});
