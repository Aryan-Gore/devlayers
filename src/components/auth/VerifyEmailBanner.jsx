import { useState } from 'react';
import useAuth from '../../hooks/useAuth';
import { describeAuthError, resendVerification } from '../../services/authService';
import Icon from '../common/Icon';
import './Auth.css';

/**
 * Shown to a signed-in person whose email address is not verified yet. Until it is, they can browse and save
 * components but the server refuses submissions. The reply to "resend" is the same whether or not it was sent.
 */
export default function VerifyEmailBanner() {
  const { user, refreshUser } = useAuth();
  const [state, setState] = useState({ busy: false, message: '', failed: false });

  if (!user || user.emailVerified) return null;

  const resend = async () => {
    setState({ busy: true, message: '', failed: false });
    try {
      const reply = await resendVerification(user.email);
      setState({ busy: false, message: reply?.message || 'If your address still needs verifying, we have sent a new link.', failed: false });
    } catch (error) {
      setState({ busy: false, message: describeAuthError(error).message, failed: true });
    }
  };

  const recheck = async () => {
    setState({ busy: true, message: '', failed: false });
    try {
      const fresh = await refreshUser();
      setState({ busy: false, message: fresh?.emailVerified ? 'Thank you, your email address is verified.' : 'Not verified yet. Open the link in the email we sent.', failed: false });
    } catch (error) {
      setState({ busy: false, message: describeAuthError(error).message, failed: true });
    }
  };

  return (
    <div className="verify-banner" role="region" aria-label="Email verification">
      <p className="verify-banner__text">
        <strong><Icon name="mail" size={14} /> Verify your email address</strong>
        We sent a link to {user.email}. You can browse and save components now, but you need a verified address to submit one.
      </p>
      <div className="community__row">
        <button type="button" className="btn btn--secondary btn--sm" onClick={resend} disabled={state.busy}>Resend email</button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={recheck} disabled={state.busy}>I have verified it</button>
      </div>
      {state.message && <p className="verify-banner__status" role={state.failed ? 'alert' : 'status'}>{state.message}</p>}
    </div>
  );
}
