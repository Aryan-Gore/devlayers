import { useId, useState } from 'react';
import './FloatingLabelInput.css';

const HINT = "We'll never share your email.";
const EMAIL = /^[^ @]+@[^ @]+[.][^ @]{2,}$/;

export default function FloatingLabelInput({ label = 'Email address', type = 'email' }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);

  const trimmed = value.trim();
  const valid = EMAIL.test(trimmed);
  const showState = touched && trimmed !== '';

  let message = HINT;
  if (showState) message = valid ? 'Looks good ✓' : 'Enter a valid email address.';

  return (
    <div className="dl-float">
      <input
        id={id}
        className="dl-float__input"
        type={type}
        placeholder=" "
        autoComplete="email"
        value={value}
        aria-invalid={showState ? !valid : undefined}
        data-valid={showState ? String(valid) : undefined}
        aria-describedby={id + '-msg'}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => setTouched(true)}
      />
      <label className="dl-float__label" htmlFor={id}>{label}</label>
      <p className="dl-float__msg" id={id + '-msg'}>{message}</p>
    </div>
  );
}
