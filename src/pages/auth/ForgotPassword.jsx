import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthCard, { FormMessage } from '../../components/auth/AuthCard';
import TextField from '../../components/auth/TextField';
import Icon from '../../components/common/Icon';
import StateMessage from '../../components/common/StateMessage';
import useAuth from '../../hooks/useAuth';
import { describeAuthError, forgotPassword } from '../../services/authService';
import { emailProblem } from '../../utils/accountValidation';

const GENERIC = 'If an account exists for that address, we have sent an email with the next steps.';

export default function ForgotPassword() {
  const { apiAvailable } = useAuth();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null); // { message }
  const failureRef = useRef(null);

  if (!apiAvailable) {
    return (
      <div className="container" style={{ paddingBlock: 'var(--space-16)' }}>
        <StateMessage icon="info" title="Accounts are not available here"
          description="This copy of DevLayers is running without its API, so password reset is switched off."
          actions={[{ label: 'Explore components', to: '/explore', variant: 'primary' }]} />
      </div>
    );
  }

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const problem = emailProblem(email);
    setFieldError(problem);
    setFailure('');
    if (problem) return;
    setBusy(true);
    try {
      const reply = await forgotPassword(email);
      setSent({ message: reply?.message || GENERIC });
    } catch (caught) {
      setFailure(describeAuthError(caught).message);
      requestAnimationFrame(() => failureRef.current?.focus());
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthCard title="Check your email" path="/forgot-password" footer={<p><Link to="/login">Back to log in</Link></p>}>
        <div className="auth__center">
          <span className="auth__icon auth__icon--ok"><Icon name="mailCheck" size={26} /></span>
          <p>{sent.message}</p>
        </div>
        <p className="field__hint" style={{ marginTop: 'var(--space-4)' }}>
          The link works once and expires after an hour. Nothing arrived? Check your spam folder or{' '}
          <button type="button" className="linklike" onClick={() => setSent(null)}>try another address</button>.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Forgot your password?"
      lead="Enter the email address of your account and we will send you a link to choose a new password."
      path="/forgot-password"
      footer={<p>Remembered it? <Link to="/login">Log in</Link></p>}
    >
      <form className="auth__form" onSubmit={submit} noValidate>
        <FormMessage innerRef={failureRef}>{failure}</FormMessage>
        <TextField id="forgot-email" label="Email" type="email" value={email} onChange={(value) => { setEmail(value); setFieldError(''); }}
          error={fieldError} autoComplete="email" autoCapitalize="none" spellCheck={false} />
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthCard>
  );
}
