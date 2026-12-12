export default {
  id: 'login-form',
  name: 'Login Form',
  description: 'Sign-in form with inline validation, error messages and a success state.',
  category: 'Forms',
  frameworks: ['HTML', 'React'],
  tags: ['form', 'login', 'validation', 'auth'],
  author: 'DevLayers',
  license: 'MIT',
  createdAt: '2026-11-24',
  featured: true,
  stats: { likes: 1790, copies: 7400 },
  dependencies: ['react'],
  docs: 'Validation runs on submit and clears as the user types. Errors are tied to fields with aria-describedby. Replace the success branch with your own request.',
  code: {
    html: `<form class="dl-form" novalidate>
  <h3 class="dl-form__title">Welcome back</h3>

  <label class="dl-form__field">
    <span>Email</span>
    <input type="email" name="email" placeholder="you@company.com" autocomplete="email" aria-describedby="email-error">
    <small id="email-error" class="dl-form__error"></small>
  </label>

  <label class="dl-form__field">
    <span>Password</span>
    <input type="password" name="password" placeholder="At least 8 characters" autocomplete="current-password" aria-describedby="password-error">
    <small id="password-error" class="dl-form__error"></small>
  </label>

  <button class="dl-form__submit" type="submit">Sign in</button>
  <p class="dl-form__success" role="status"></p>
</form>`,
    css: `.dl-form {
  width: 340px;
  display: grid;
  gap: 10px;
  padding: 24px;
  border: 1px solid #E5E7EB;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 24px rgba(17, 24, 39, 0.06);
}

.dl-form__title {
  margin: 0;
  font-size: 22px;
}

.dl-form__field {
  display: grid;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  color: #374151;
}

.dl-form__field input {
  height: 44px;
  padding: 0 14px;
  border: 1px solid #D1D5DB;
  border-radius: 10px;
  background: #F9FAFB;
  font-size: 15px;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.dl-form__field input:focus {
  outline: none;
  border-color: #E11D48;
  box-shadow: 0 0 0 4px #FECDD3;
  background: #fff;
}

.dl-form__field input[aria-invalid='true'] {
  border-color: #BE123C;
}

.dl-form__error {
  min-height: 14px;
  font-size: 12px;
  color: #BE123C;
  font-weight: 500;
}

.dl-form__submit {
  height: 46px;
  border: 0;
  border-radius: 10px;
  background: #E11D48;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
  transition: background 160ms ease;
}

.dl-form__submit:hover {
  background: #BE123C;
}

.dl-form__success {
  margin: 0;
  min-height: 20px;
  color: #15803D;
  font-size: 14px;
  font-weight: 600;
  text-align: center;
}`,
    javascript: `const form = document.querySelector('.dl-form');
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
});`,
    react: `import { useState } from 'react';
import './LoginForm.css';

function validate({ email, password }) {
  const errors = {};
  if (!email) errors.email = 'Email is required.';
  else if (!/^[^ @]+@[^ @]+[.][^ @]{2,}$/.test(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  else if (password.length < 8) errors.password = 'Use at least 8 characters.';
  return errors;
}

export default function LoginForm({ onSubmit }) {
  const [values, setValues] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setDone(false);
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length === 0) {
      onSubmit?.(values);
      setDone(true);
      setValues({ email: '', password: '' });
    }
  };

  return (
    <form className="dl-form" onSubmit={handleSubmit} noValidate>
      <h3 className="dl-form__title">Welcome back</h3>

      <label className="dl-form__field">
        <span>Email</span>
        <input
          type="email"
          name="email"
          value={values.email}
          onChange={handleChange}
          placeholder="you@company.com"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          aria-describedby="email-error"
        />
        <small id="email-error" className="dl-form__error">{errors.email}</small>
      </label>

      <label className="dl-form__field">
        <span>Password</span>
        <input
          type="password"
          name="password"
          value={values.password}
          onChange={handleChange}
          placeholder="At least 8 characters"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          aria-describedby="password-error"
        />
        <small id="password-error" className="dl-form__error">{errors.password}</small>
      </label>

      <button className="dl-form__submit" type="submit">Sign in</button>
      <p className="dl-form__success" role="status">{done ? 'Signed in successfully ✓' : ''}</p>
    </form>
  );
}`,
  },
};
