import { useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import AuthCard, { FormMessage } from '../../components/auth/AuthCard';
import PasswordChecklist from '../../components/auth/PasswordChecklist';
import PasswordField from '../../components/auth/PasswordField';
import TextField from '../../components/auth/TextField';
import Icon from '../../components/common/Icon';
import StateMessage from '../../components/common/StateMessage';
import useAuth from '../../hooks/useAuth';
import { describeAuthError, register } from '../../services/authService';
import { collapseSpaces, normalizeEmail, normalizeUsername, validateRegistration } from '../../utils/accountValidation';

const EMPTY = { fullName: '', username: '', email: '', password: '', confirmPassword: '', acceptTerms: false };
const FIELD_LABELS = { fullName: 'Full name', username: 'Username', email: 'Email', password: 'Password', confirmPassword: 'Confirm password', acceptTerms: 'Terms' };

export default function Register() {
  const { isAuthenticated, apiAvailable } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [shown, setShown] = useState(false);          // show the browser-side problems (after the first attempt)
  const [serverErrors, setServerErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);       // { email, message }
  const summaryRef = useRef(null);

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage icon="info" title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so registration is switched off."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }
  if (isAuthenticated && !created) return <Navigate to="/dashboard" replace />;

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setFailure('');
  };

  const local = validateRegistration(form);
  const errors = { ...(shown ? local.errors : {}) };
  for (const [field, message] of Object.entries(serverErrors)) if (message) errors[field] = message;

  const focusSummary = () => requestAnimationFrame(() => summaryRef.current?.focus());

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setShown(true);
    if (!local.valid) {
      setFailure('Please fix the highlighted fields.');
      focusSummary();
      return;
    }
    setBusy(true);
    setFailure('');
    setServerErrors({});
    try {
      const reply = await register({
        ...form,
        fullName: collapseSpaces(form.fullName),
        username: normalizeUsername(form.username),
        email: normalizeEmail(form.email),
      });
      setCreated({ email: normalizeEmail(form.email), message: reply?.message });
      setForm(EMPTY); // the password never stays in state after the request
    } catch (caught) {
      const described = describeAuthError(caught);
      setServerErrors(described.fields);
      setFailure(described.message);
      setForm((current) => ({ ...current, password: '', confirmPassword: '' }));
      focusSummary();
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <AuthCard title="Check your email" path="/register">
        <div className="auth__center">
          <span className="auth__icon auth__icon--ok"><Icon name="mailCheck" size={26} /></span>
          <p>{created.message || `Account created. We sent a confirmation link to ${created.email}.`}</p>
        </div>
        <ol className="auth__steps">
          <li>Open the email and follow the link to verify your address. The link works once and expires after a day.</li>
          <li>Then log in. You need a verified address to submit components.</li>
        </ol>
        <p className="field__hint">Nothing arrived? Check your spam folder, then log in and use “Resend email”.</p>
        <Link to="/login" className="btn btn--primary auth__submit" style={{ marginTop: 'var(--space-5)' }}>Go to log in</Link>
      </AuthCard>
    );
  }

  const problems = Object.entries(errors).filter(([, message]) => message);

  return (
    <AuthCard
      title="Create your account"
      lead="Contribute components, follow your submissions and keep a list of favorites."
      path="/register"
      wide
      footer={<p>Already have an account? <Link to="/login">Log in</Link></p>}
    >
      <form className="auth__form" onSubmit={submit} noValidate>
        <FormMessage innerRef={summaryRef}>
          {failure && (
            <>
              {failure}
              {problems.length > 0 && <ul>{problems.map(([field, message]) => <li key={field}>{FIELD_LABELS[field] ?? field}: {message}</li>)}</ul>}
            </>
          )}
        </FormMessage>
        <TextField id="reg-name" label="Full name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" />
        <div className="auth__split">
          <TextField id="reg-username" label="Username" value={form.username} onChange={set('username')} error={errors.username}
            hint="3 to 30 letters, digits, - or _. Shown on your public profile." autoComplete="username" autoCapitalize="none" spellCheck={false} />
          <TextField id="reg-email" label="Email" type="email" value={form.email} onChange={set('email')} error={errors.email}
            hint="Used to verify your account. Never shown publicly." autoComplete="email" autoCapitalize="none" spellCheck={false} />
        </div>
        <PasswordField id="reg-password" label="Password" value={form.password} onChange={set('password')} error={errors.password}
          autoComplete="new-password" describedBy="password-rules">
          <PasswordChecklist password={form.password} username={form.username} email={form.email} />
        </PasswordField>
        <PasswordField id="reg-confirm" label="Confirm password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} autoComplete="new-password" />
        <div>
          <label className="auth__check" htmlFor="reg-terms">
            <input id="reg-terms" type="checkbox" checked={form.acceptTerms} onChange={(event) => set('acceptTerms')(event.target.checked)}
              aria-invalid={errors.acceptTerms ? true : undefined} aria-describedby={errors.acceptTerms ? 'reg-terms-error' : undefined} />
            <span>I have read and accept the <Link to="/terms" target="_blank" rel="noopener">terms of use</Link>.</span>
          </label>
          {errors.acceptTerms && <p className="field__error" id="reg-terms-error">{errors.acceptTerms}</p>}
        </div>
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Creating your account…' : 'Create account'}
        </button>
      </form>
    </AuthCard>
  );
}
