import { useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import AuthCard, { FormMessage } from '../../components/auth/AuthCard';
import PasswordField from '../../components/auth/PasswordField';
import StateMessage from '../../components/common/StateMessage';
import useAuth from '../../hooks/useAuth';
import { describeAuthError } from '../../services/authService';
import { safeInternalPath } from '../../utils/routeGuards';

export default function Login() {
  const { login, isAuthenticated, apiAvailable } = useAuth();
  const location = useLocation();
  const target = safeInternalPath(location.state?.from, '/dashboard');
  const notice = typeof location.state?.notice === 'string' ? location.state.notice : '';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const messageRef = useRef(null);

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage icon="info" title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so sign-in is switched off."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }
  if (isAuthenticated) return <Navigate to={target} replace />;

  const fail = (message) => {
    setError(message);
    requestAnimationFrame(() => messageRef.current?.focus());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (!identifier.trim() || !password) {
      fail('Enter your email address or username, and your password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await login({ identifier, password }); // success: the session store changes and <Navigate> above takes over
    } catch (caught) {
      setPassword('');
      fail(describeAuthError(caught).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Log in"
      lead="Welcome back. Log in to submit components, track your submissions and keep your saved components."
      path="/login"
      footer={(
        <>
          <p>New to DevLayers? <Link to="/register">Create an account</Link></p>
        </>
      )}
    >
      <form className="auth__form" onSubmit={submit} noValidate>
        <FormMessage tone="success">{notice}</FormMessage>
        <FormMessage innerRef={messageRef}>{error}</FormMessage>
        <div className="field">
          <label className="field__label" htmlFor="login-identifier">Email or username</label>
          <input
            id="login-identifier"
            className="input"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </div>
        <PasswordField id="login-password" label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
        <div className="auth__between">
          <Link to="/forgot-password">Forgot your password?</Link>
        </div>
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </AuthCard>
  );
}
