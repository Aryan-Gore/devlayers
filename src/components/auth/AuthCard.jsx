import Seo from '../common/Seo';
import './Auth.css';

/** The centered card every sign-in page uses. Auth pages are never indexed. */
export default function AuthCard({ title, lead, path, children, footer, wide = false }) {
  return (
    <div className="container auth">
      <Seo title={title} path={path} noindex />
      <section className={'auth__card' + (wide ? ' auth__card--wide' : '')} aria-labelledby="auth-title">
        <h1 id="auth-title" className="auth__title">{title}</h1>
        {lead && <p className="auth__lead">{lead}</p>}
        {children}
        {footer && <div className="auth__footer">{footer}</div>}
      </section>
    </div>
  );
}

/** A form-level message. `tone`: 'error' (announced at once) or 'success' / 'info' (polite). */
export function FormMessage({ tone = 'error', children, innerRef }) {
  if (!children) return null;
  return (
    <div ref={innerRef} tabIndex={-1} className={`auth__message auth__message--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
