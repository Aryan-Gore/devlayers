import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthCard, { FormMessage } from '../../components/auth/AuthCard';
import PasswordChecklist from '../../components/auth/PasswordChecklist';
import PasswordField from '../../components/auth/PasswordField';
import Icon from '../../components/common/Icon';
import StateMessage from '../../components/common/StateMessage';
import useAuth from '../../hooks/useAuth';
import { clearSession, forgetSignIn } from '../../services/authSession';
import { describeAuthError, resetPassword } from '../../services/authService';
import { validateNewPassword } from '../../utils/accountValidation';

export default function ResetPassword() {
  const { apiAvailable } = useAuth();
  const [params, setParams] = useSearchParams();
  const [token] = useState(() => (params.get('token') ?? '').trim());
  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [shown, setShown] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [linkProblem, setLinkProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const failureRef = useRef(null);

  // The link carries a secret: take it out of the address bar (history, screenshots, Referer) as soon as it is read.
  useEffect(() => {
    if (!params.has('token')) return;
    const next = new URLSearchParams(params);
    next.delete('token');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage icon="info" title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so password reset is switched off."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }

  if (!token && !done) {
    return (
      <AuthCard title="This reset link is incomplete" path="/reset-password"
        footer={<p><Link to="/login">Back to log in</Link></p>}>
        <p className="auth__lead">Open the link from the email exactly as it was sent, or ask for a new one.</p>
        <Link to="/forgot-password" className="btn btn--primary auth__submit">Request a new link</Link>
      </AuthCard>
    );
  }

  if (done) {
    return (
      <AuthCard title="Password changed" path="/reset-password">
        <div className="auth__center">
          <span className="auth__icon auth__icon--ok"><Icon name="checkCircle" size={26} /></span>
          <p>Your password was changed and you have been signed out everywhere. Log in with the new password.</p>
        </div>
        <Link to="/login" className="btn btn--primary auth__submit" style={{ marginTop: 'var(--space-5)' }}>Go to log in</Link>
      </AuthCard>
    );
  }

  const local = validateNewPassword(form, {});
  const errors = { ...(shown ? local.errors : {}) };
  for (const [field, message] of Object.entries(serverErrors)) if (message) errors[field] = message;

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setFailure('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setShown(true);
    if (!local.valid) return;
    setBusy(true);
    setFailure('');
    try {
      await resetPassword({ token, password: form.password, confirmPassword: form.confirmPassword });
      // The server ended every session of this account; mirror that here so this browser does not keep a stale one.
      clearSession();
      forgetSignIn();
      setForm({ password: '', confirmPassword: '' });
      setDone(true);
    } catch (caught) {
      const described = describeAuthError(caught);
      setServerErrors(described.fields);
      setFailure(described.message);
      setLinkProblem(Object.keys(described.fields).length === 0 && caught?.status !== 429 && !caught?.network);
      requestAnimationFrame(() => failureRef.current?.focus());
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Choose a new password" lead="Pick a password you do not use anywhere else." path="/reset-password"
      footer={<p><Link to="/login">Back to log in</Link></p>}>
      <form className="auth__form" onSubmit={submit} noValidate>
        <FormMessage innerRef={failureRef}>
          {failure && (
            <>
              {failure}
              {linkProblem && <> <Link to="/forgot-password">Request a new link</Link>.</>}
            </>
          )}
        </FormMessage>
        <PasswordField id="reset-password" label="New password" value={form.password} onChange={set('password')} error={errors.password}
          autoComplete="new-password" describedBy="password-rules">
          <PasswordChecklist password={form.password} />
        </PasswordField>
        <PasswordField id="reset-confirm" label="Confirm new password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} autoComplete="new-password" />
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </AuthCard>
  );
}
