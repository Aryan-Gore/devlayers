import { useState } from 'react';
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
}
