/** A labelled text input with an error line. Used by the account forms. */
export default function TextField({ id, label, value, onChange, error, hint, type = 'text', autoComplete, required = true, multiline = false, rows = 3, maxLength, optionalLabel = false, ...rest }) {
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const shared = {
    id,
    className: 'input',
    value,
    onChange: (event) => onChange(event.target.value),
    autoComplete,
    required,
    maxLength,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': described,
    ...rest,
  };
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {optionalLabel && <span className="field__optional"> (optional)</span>}
      </label>
      {multiline ? (
        <textarea {...shared} rows={rows} style={{ height: 'auto', paddingBlock: 'var(--space-3)', resize: 'vertical' }} />
      ) : (
        <input {...shared} type={type} />
      )}
      {hint && !error && <p className="field__hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field__error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}
