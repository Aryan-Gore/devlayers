import { useRef, useState } from 'react';
import './Tabs.css';

const TABS = [
  { id: 'overview', label: 'Overview', body: 'A summary of the project: status, owners and the next milestone.' },
  { id: 'activity', label: 'Activity', body: 'Recent commits, reviews and deployments appear here.' },
  { id: 'settings', label: 'Settings', body: 'Manage members, integrations and notification preferences.' },
];

export default function Tabs({ tabs = TABS, label = 'Project sections' }) {
  const [active, setActive] = useState(tabs[0].id);
  const refs = useRef({});

  const move = (index) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    setActive(next.id);
    refs.current[next.id]?.focus();
  };

  const onKeyDown = (event, index) => {
    const handlers = {
      ArrowRight: () => move(index + 1),
      ArrowLeft: () => move(index - 1),
      Home: () => move(0),
      End: () => move(tabs.length - 1),
    };
    if (handlers[event.key]) {
      event.preventDefault();
      handlers[event.key]();
    }
  };

  return (
    <div className="dl-tabs">
      <div className="dl-tabs__list" role="tablist" aria-label={label}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(node) => { refs.current[tab.id] = node; }}
            type="button"
            role="tab"
            id={'tab-' + tab.id}
            aria-controls={'panel-' + tab.id}
            aria-selected={active === tab.id}
            tabIndex={active === tab.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={'panel-' + tab.id} aria-labelledby={'tab-' + tab.id} tabIndex={0} hidden={active !== tab.id}>
          <p>{tab.body}</p>
        </div>
      ))}
    </div>
  );
}
