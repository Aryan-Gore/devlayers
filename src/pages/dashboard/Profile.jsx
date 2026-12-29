import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FormMessage } from '../../components/auth/AuthCard';
import TextField from '../../components/auth/TextField';
import Avatar from '../../components/common/Avatar';
import Icon from '../../components/common/Icon';
import useAuth from '../../hooks/useAuth';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { describeAuthError } from '../../services/authService';
import { PROFILE_LIMITS, updateMyProfile } from '../../services/userService';
import { validateProfile } from '../../utils/accountValidation';

const fromUser = (user) => ({
  fullName: user?.fullName ?? '',
  bio: user?.profile?.bio ?? '',
  avatarUrl: user?.profile?.avatarUrl ?? '',
  websiteUrl: user?.profile?.websiteUrl ?? '',
  githubUrl: user?.profile?.githubUrl ?? '',
  linkedinUrl: user?.profile?.linkedinUrl ?? '',
});

export default function Profile() {
  const { user } = useAuth();
  const saved = useMemo(() => fromUser(user), [user]);
  const [form, setForm] = useState(saved);
  const [shown, setShown] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [message, setMessage] = useState({ tone: 'success', text: '' });
  const [busy, setBusy] = useState(false);
  const messageRef = useRef(null);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedChanges(dirty);

  const local = validateProfile(form);
  const errors = { ...(shown ? local.errors : {}) };
  for (const [field, text] of Object.entries(serverErrors)) if (text) errors[field] = text;

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setMessage({ tone: 'success', text: '' });
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setShown(true);
    if (!local.valid) {
      setMessage({ tone: 'error', text: 'Please fix the highlighted fields.' });
      requestAnimationFrame(() => messageRef.current?.focus());
      return;
    }
    setBusy(true);
    setServerErrors({});
    setMessage({ tone: 'success', text: '' });
    try {
      const updated = await updateMyProfile(form);
      setForm(fromUser(updated));
      setShown(false);
      setMessage({ tone: 'success', text: 'Your profile was saved.' });
    } catch (caught) {
      const described = describeAuthError(caught);
      setServerErrors(described.fields);
      setMessage({ tone: 'error', text: described.message });
    } finally {
      setBusy(false);
      requestAnimationFrame(() => messageRef.current?.focus());
    }
  };

  if (!user) return null;

  return (
    <div className="splitview">
      <form className="panel" onSubmit={submit} noValidate aria-labelledby="profile-h">
        <h2 id="profile-h" className="panel__title">Your profile</h2>
        <p className="panel__note">Your full name, bio and links appear on your public profile. Your email address never does.</p>
        <FormMessage tone={message.tone} innerRef={messageRef}>{message.text}</FormMessage>
        <div className="formgrid" style={{ marginTop: 'var(--space-4)' }}>
          <div className="formgrid__full">
            <TextField id="profile-name" label="Full name" value={form.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" maxLength={PROFILE_LIMITS.fullNameMax} />
          </div>
          <div className="formgrid__full">
            <TextField id="profile-bio" label="Bio" value={form.bio} onChange={set('bio')} error={errors.bio} required={false} optionalLabel multiline rows={4}
              hint={`${form.bio.trim().length}/${PROFILE_LIMITS.bioMax} characters`} />
          </div>
          <div className="formgrid__full">
            <TextField id="profile-avatar" label="Avatar address" type="url" value={form.avatarUrl} onChange={set('avatarUrl')} error={errors.avatarUrl} required={false} optionalLabel
              hint="A link to a picture, starting with https://. Without one, your initials are shown." autoComplete="off" spellCheck={false} />
          </div>
          <TextField id="profile-website" label="Website" type="url" value={form.websiteUrl} onChange={set('websiteUrl')} error={errors.websiteUrl} required={false} optionalLabel placeholder="https://example.com" autoComplete="url" spellCheck={false} />
          <TextField id="profile-github" label="GitHub" type="url" value={form.githubUrl} onChange={set('githubUrl')} error={errors.githubUrl} required={false} optionalLabel placeholder="https://github.com/username" autoComplete="off" spellCheck={false} />
          <TextField id="profile-linkedin" label="LinkedIn" type="url" value={form.linkedinUrl} onChange={set('linkedinUrl')} error={errors.linkedinUrl} required={false} optionalLabel placeholder="https://www.linkedin.com/in/username" autoComplete="off" spellCheck={false} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn--secondary" onClick={() => { setForm(saved); setShown(false); setServerErrors({}); setMessage({ tone: 'success', text: '' }); }} disabled={!dirty || busy}>Reset</button>
          <button type="submit" className="btn btn--primary" disabled={busy || !dirty} aria-busy={busy || undefined}>{busy ? 'Saving…' : 'Save profile'}</button>
        </div>
      </form>

      <aside className="panel" aria-labelledby="account-h">
        <h2 id="account-h" className="panel__title">Account</h2>
        <div className="community__row" style={{ marginBottom: 'var(--space-4)' }}>
          <Avatar name={form.fullName || user.fullName} src={form.avatarUrl} size={56} />
          <div>
            <strong>{form.fullName || user.fullName}</strong>
            <span className="dtable__sub">@{user.username}</span>
          </div>
        </div>
        <dl className="kv">
          <dt>Username</dt><dd>{user.username}</dd>
          <dt>Email</dt>
          <dd>
            {user.email}{' '}
            {user.emailVerified
              ? <span className="badge badge--accent"><Icon name="verified" size={12} /> Verified</span>
              : <span className="badge">Not verified</span>}
          </dd>
        </dl>
        <p className="panel__note" style={{ marginTop: 'var(--space-4)' }}>
          Your username and email cannot be changed here.
        </p>
        <Link to={`/users/${encodeURIComponent(user.username)}`} className="btn btn--secondary btn--sm">View public profile</Link>
      </aside>
    </div>
  );
}
