import Icon from './Icon';
import './ToastNotification.css';

/** Presentational toast stack. State lives in ToastContext. */
export default function ToastNotification({ toasts, onDismiss }) {
  return (
    <div className="toast-region" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={'toast toast--' + toast.type} role="status">
          <span className="toast__icon">
            <Icon name={toast.type === 'error' ? 'close' : 'check'} size={16} />
          </span>
          <p className="toast__message">{toast.message}</p>
          <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification">
            <Icon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
