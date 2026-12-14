import ComponentCard from './ComponentCard';
import cx from '../../utils/cx';
import './ComponentGrid.css';

/** Responsive grid of ComponentCards. `columns`: 3 | 4. `busy` dims the grid while a new page loads. */
export default function ComponentGrid({ components, columns = 3, busy = false, linkState, label }) {
  return (
    <ul className={cx('cgrid', `cgrid--${columns}`, busy && 'is-busy')} aria-busy={busy} aria-label={label}>
      {components.map((component) => (
        <li key={component.id}>
          <ComponentCard component={component} linkState={linkState} />
        </li>
      ))}
    </ul>
  );
}

/** Same dimensions as real cards, so loading causes no layout shift. */
export function ComponentGridSkeleton({ count = 6, columns = 3 }) {
  return (
    <ul className={cx('cgrid', `cgrid--${columns}`)} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index}>
          <div className="cskel">
            <div className="cskel__preview skeleton" />
            <div className="cskel__body">
              <span className="skeleton cskel__line cskel__line--tiny" />
              <span className="skeleton cskel__line cskel__line--title" />
              <span className="skeleton cskel__line" />
              <span className="skeleton cskel__line cskel__line--short" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
