import { useState } from 'react';
import { isValidEmail } from '../../utils/validators';
import { subscribe } from '../../services/newsletterService';
import { useToast } from '../../context/ToastContext';
import './NewsletterForm.css';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('idle'); // idle | loading | success
  const toast = useToast();

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!isValidEmail(email)) {
      setError(email.trim() ? 'Enter a valid email address.' : 'Email is required.');
      setStatus('idle');
      return;
    }

    setError('');
    setStatus('loading');
    await subscribe(email);
    setStatus('success');
    setEmail('');
    toast.show('You’re on the list. New components land weekly.', { type: 'success' });
  };

  return (
    <form className="newsletter" onSubmit={handleSubmit} noValidate>
      <div className="field newsletter__field">
        <label htmlFor="newsletter-email" className="sr-only">Email address</label>
        <input
          id="newsletter-email"
          className="input"
          type="email"
          name="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (error) setError('');
            if (status === 'success') setStatus('idle');
          }}
          placeholder="you@company.com"
          autoComplete="email"
          maxLength={254}
          aria-invalid={Boolean(error)}
          aria-describedby="newsletter-feedback"
        />
        <button type="submit" className="btn btn--primary" disabled={status === 'loading'}>
          {status === 'loading' ? 'Subscribing…' : 'Subscribe'}
        </button>
      </div>

      <p id="newsletter-feedback" className="newsletter__feedback" role="status">
        {error && <span className="field__error">{error}</span>}
        {status === 'success' && <span className="field__success">Thanks! You’re subscribed.</span>}
      </p>
    </form>
  );
}
