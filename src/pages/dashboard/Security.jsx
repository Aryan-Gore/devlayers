import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormMessage } from '../../components/auth/AuthCard';
import PasswordChecklist from '../../components/auth/PasswordChecklist';
import PasswordField from '../../components/auth/PasswordField';
import { useToast } from '../../context/ToastContext';
import useAuth from '../../hooks/useAuth';
import { changePassword, describeAuthError } from '../../services/authService';
import { validateNewPassword } from '../../utils/accountValidation';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function Security() {
  const { user, logoutEverywhere } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [shown, setShown] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [message, setMessage] = useState({ tone: 'success', text: '' });
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const messageRef = useRef(null);

  const local = validateNewPassword({ password: form.newPassword, confirmPassword: form.confirmPassword }, { username: user?.username, email: user?.email });
  const errors = {};
  if (shown) {
    if (!form.currentPassword) errors.currentPassword = 'Enter your current password.';
    if (local.errors.password) errors.newPassword = local.errors.password;
    if (local.errors.confirmPassword) errors.confirmPassword = local.errors.confirmPassword;
    if (form.newPassword && form.newPassword === form.currentPassword) errors.newPassword = 'Choose a password that is different from the current one.';
  }
  for (const [field, text] of Object.entries(serverErrors)) if (text) errors[field] = text;

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setMessage({ tone: 'success', text: '' });
  };
  const speak = (tone, text) => {
    setMessage({ tone, text });
    requestAnimationFrame(() => messageRef.current?.focus());
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setShown(true);
    if (!form.currentPassword || !local.valid || form.newPassword === form.currentPassword) {
      speak('error', 'Please fix the highlighted fields.');
      return;
    }
    setBusy(true);
    setServerErrors({});
    try {
      await changePassword(form);
      setForm(EMPTY);
      setShown(false);
      speak('success', 'Your password was changed. Your other devices were signed out.');
    } catch (caught) {
      const described = describeAuthError(caught);
      setServerErrors({
        currentPassword: described.fields.currentPassword,
        newPassword: described.fields.newPassword ?? described.fields.password,
        confirmPassword: described.fields.confirmPassword,
      });
      speak('error', described.message);
    } finally {
      setBusy(false);
    }
  };

  const signOutEverywhere = async () => {
    if (!window.confirm('Sign out of every device, including this one?')) return;
    setLeaving(true);
    try {
      await logoutEverywhere();
      toast.show('You have been signed out everywhere.', { type: 'success' });
      navigate('/login', { replace: true });
    } catch (caught) {
      setLeaving(false);
      speak('error', describeAuthError(caught).message);
    }
  };

  return (
    <div className="splitview">
      <form className="panel" onSubmit={submit} noValidate aria-labelledby="pw-h">
        <h2 id="pw-h" className="panel__title">Change password</h2>
        <p className="panel__note">After you change it, your other devices are signed out and must log in again.</p>
        <FormMessage tone={message.tone} innerRef={messageRef}>{message.text}</FormMessage>
        <div className="auth__form" style={{ marginTop: 'var(--space-4)' }}>
          <PasswordField id="pw-current" label="Current password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.currentPassword} autoComplete="current-password" />
          <PasswordField id="pw-new" label="New password" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword} autoComplete="new-password" describedBy="password-rules">
            <PasswordChecklist password={form.newPassword} username={user?.username} email={user?.email} />
          </PasswordField>
          <PasswordField id="pw-confirm" label="Confirm new password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.confirmPassword} autoComplete="new-password" />
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Saving…' : 'Change password'}</button>
        </div>
      </form>

      <aside className="panel" aria-labelledby="sess-h">
        <h2 id="sess-h" className="panel__title">Sessions</h2>
        <p className="panel__note">
          You stay signed in on this browser until you log out. If you lost a device or suspect someone else has your
          password, sign out everywhere and then change your password.
        </p>
        <button type="button" className="btn btn--secondary" onClick={signOutEverywhere} disabled={leaving} aria-busy={leaving || undefined}>
          {leaving ? 'Signing out…' : 'Sign out of all devices'}
        </button>
      </aside>
    </div>
  );
}
