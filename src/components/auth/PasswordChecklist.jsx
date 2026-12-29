import Icon from '../common/Icon';
import { passwordChecks } from '../../utils/passwordRules';
import cx from '../../utils/cx';

/** What a new password still needs, updated as the person types. Guidance only: the server checks again. */
export default function PasswordChecklist({ password, username, email, id = 'password-rules' }) {
  const checks = passwordChecks(password, { username, email });
  return (
    <ul className="pwrules" id={id} aria-label="Password requirements">
      {checks.map((check) => (
        <li key={check.id} className={cx('pwrules__item', check.ok && 'is-ok')}>
          <Icon name={check.ok ? 'check' : 'close'} size={14} />
          <span>{check.label}</span>
          <span className="sr-only">{check.ok ? ' (met)' : ' (not met yet)'}</span>
        </li>
      ))}
    </ul>
  );
}
