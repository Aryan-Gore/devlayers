import { Link } from 'react-router-dom';
import Icon from './Icon';
import cx from '../../utils/cx';
import './StateMessage.css';

/**
 * One consistent layout for empty, error and not-found states.
 * actions: [{ label, onClick? , to?, variant: 'primary'|'secondary', icon? }]
 */
export default function StateMessage({ icon = 'inbox', tone = 'neutral', title, description, actions = [], headingLevel = 2 }) {
  const Heading = `h${headingLevel}`;

  return (
    <div className={cx('state', `state--${tone}`)} role={tone === 'error' ? 'alert' : undefined}>
      <span className="state__icon">
        <Icon name={icon} size={26} />
      </span>
      <Heading className="state__title">{title}</Heading>
      {description && <p className="state__desc">{description}</p>}
      {actions.length > 0 && (
        <div className="state__actions">
          {actions.map((action) => {
            const className = cx('btn', action.variant === 'primary' ? 'btn--primary' : 'btn--secondary');
            const content = (
              <>
                {action.icon && <Icon name={action.icon} size={16} />}
                {action.label}
              </>
            );
            return action.to ? (
              <Link key={action.label} to={action.to} className={className}>{content}</Link>
            ) : (
              <button key={action.label} type="button" className={className} onClick={action.onClick}>{content}</button>
            );
          })}
        </div>
      )}
    </div>
  );
}
