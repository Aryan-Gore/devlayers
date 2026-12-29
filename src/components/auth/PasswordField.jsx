import { useState } from 'react';
import Icon from '../common/Icon';

/** A password input with a show/hide button. The value lives in the parent form's state only. */
export default function PasswordField({ id, label, value, onChange, error, hint, autoComplete = 'current-password', describedBy, required = true, children }) {
  const [visible, setVisible] = useState(false);
  const described = [describedBy, error ? `${id}-error` : hint ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="pwfield">
        <input
          id={id}
          className="input pwfield__input"
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
        />
        <button type="button" className="pwfield__toggle" onClick={() => setVisible((shown) => !shown)} aria-pressed={visible} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
          <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      {hint && !error && <p className="field__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field__error" id={`${id}-error`}>{error}</p>}
      {children}
    </div>
  );
}
