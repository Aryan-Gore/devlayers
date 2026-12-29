import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthCard, { FormMessage } from '../../components/auth/AuthCard';
import TextField from '../../components/auth/TextField';
import Icon from '../../components/common/Icon';
import StateMessage from '../../components/common/StateMessage';
import useAuth from '../../hooks/useAuth';
import { describeAuthError, resendVerification, verifyEmail } from '../../services/authService';
import { emailProblem } from '../../utils/accountValidation';

/** Asks for a new link when the one in the email did not work. The answer is the same for every address. */
function ResendForm({ initialEmail = '' }) {
  const [email, setEmail] = useState(initialEmail);
  const [problem, setProblem] = useState('');
  const [result, setResult] = useState({ message: '', failed: false });
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const invalid = emailProblem(email);
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const reply = await resendVerification(email);
      setResult({ message: reply?.message || 'If that address needs verifying, we have sent a new link.', failed: false });
    } catch (caught) {
      setResult({ message: describeAuthError(caught).message, failed: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth__form" onSubmit={submit} noValidate style={{ marginTop: 'var(--space-5)' }}>
      <TextField id="resend-email" label="Send a new link to" type="email" value={email} onChange={(value) => { setEmail(value); setProblem(''); }}
        error={problem} autoComplete="email" autoCapitalize="none" spellCheck={false} />
      <FormMessage tone={result.failed ? 'error' : 'success'}>{result.message}</FormMessage>
      <button type="submit" className="btn btn--secondary auth__submit" disabled={busy} aria-busy={busy || undefined}>
        {busy ? 'Sending…' : 'Send a new link'}
      </button>
    </form>
  );
}

export default function VerifyEmail() {
  const { apiAvailable, isAuthenticated, user, refreshUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const [token] = useState(() => (params.get('token') ?? '').trim());
  const [state, setState] = useState({ status: token ? 'verifying' : 'missing', message: '' });
  const requestRef = useRef(null);

  // Take the secret out of the address bar once it has been read.
  useEffect(() => {
    if (!params.has('token')) return;
    const next = new URLSearchParams(params);
    next.delete('token');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One request per link, even when React runs effects twice in development: a verification token works once,
  // so a second request would turn a success into an error.
  useEffect(() => {
    if (!token || !apiAvailable) return undefined;
    requestRef.current ??= verifyEmail(token).then(
      (reply) => ({ status: 'done', message: reply?.message || 'Your email address is verified.' }),
      (caught) => ({ status: 'failed', message: describeAuthError(caught).message }),
    );
    let active = true;
    requestRef.current.then((result) => {
      if (!active) return;
      setState(result);
    });
    return () => {
      active = false;
    };
  }, [token, apiAvailable]);

  // If this browser is signed in as the person who just verified, update the cached account (banner disappears).
  const verified = state.status === 'done';
  useEffect(() => {
    if (verified && isAuthenticated) refreshUser().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verified]);

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage icon="info" title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so email verification is switched off."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }

  if (state.status === 'verifying') {
    return (
      <AuthCard title="Verifying your email…" path="/verify-email">
        <p className="auth__lead" role="status">One moment while we check your link.</p>
      </AuthCard>
    );
  }

  if (state.status === 'done') {
    return (
      <AuthCard title="Email verified" path="/verify-email">
        <div className="auth__center">
          <span className="auth__icon auth__icon--ok"><Icon name="verified" size={26} /></span>
          <p>{state.message}</p>
        </div>
        <Link to={isAuthenticated ? '/dashboard' : '/login'} className="btn btn--primary auth__submit" style={{ marginTop: 'var(--space-5)' }}>
          {isAuthenticated ? 'Go to your dashboard' : 'Go to log in'}
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={state.status === 'missing' ? 'This link is incomplete' : 'We could not verify your email'}
      lead={state.status === 'missing'
        ? 'Open the link from the email exactly as it was sent, or ask for a new one.'
        : state.message}
      path="/verify-email"
      footer={<p><Link to="/login">Back to log in</Link></p>}
    >
      <ResendForm initialEmail={user?.email ?? ''} />
    </AuthCard>
  );
}
