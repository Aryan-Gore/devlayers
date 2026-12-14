import { useRef } from 'react';
import { getFramework } from '../../data/frameworks';
import cx from '../../utils/cx';
import './FrameworkTabs.css';

/**
 * The framework selector, built as WAI-ARIA tabs (arrow keys, Home, End).
 * It only offers frameworks the component actually has code for.
 * The element with id `panelId` is the tab panel it controls.
 */
export default function FrameworkTabs({ frameworks, value, onChange, panelId, idPrefix = 'fw' }) {
  const refs = useRef({});

  const move = (index) => {
    const next = frameworks[(index + frameworks.length) % frameworks.length];
    onChange(next);
    refs.current[next]?.focus();
  };

  const onKeyDown = (event, index) => {
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: frameworks.length - 1 };
    if (event.key in keys) {
      event.preventDefault();
      move(keys[event.key]);
    }
  };

  return (
    <div className="fwtabs" role="tablist" aria-label="Framework">
      {frameworks.map((name, index) => {
        const selected = name === value;
        return (
          <button
            key={name}
            ref={(node) => { refs.current[name] = node; }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${name}`}
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            className={cx('fwtabs__tab', selected && 'is-selected')}
            onClick={() => onChange(name)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {name}
            <span className="fwtabs__file">{getFramework(name)?.filename}</span>
          </button>
        );
      })}
    </div>
  );
}
