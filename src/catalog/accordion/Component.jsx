import { useId, useState } from 'react';
import './Accordion.css';

const ITEMS = [
  { title: 'What is included in the free plan?', body: 'Unlimited public projects, community support and all core components.' },
  { title: 'Can I use components commercially?', body: 'Yes. Each component lists its license, and most are MIT licensed.' },
  { title: 'How do I customize the colors?', body: 'Override the CSS custom properties at the top of each stylesheet.' },
];

export default function Accordion({ items = ITEMS, defaultOpen = 0 }) {
  const [open, setOpen] = useState(defaultOpen);
  const base = useId();

  return (
    <div className="dl-acc">
      {items.map((item, index) => {
        const expanded = open === index;
        return (
          <div key={item.title}>
            <h3 className="dl-acc__item">
              <button
                type="button"
                className="dl-acc__btn"
                id={base + '-btn-' + index}
                aria-expanded={expanded}
                aria-controls={base + '-panel-' + index}
                onClick={() => setOpen(expanded ? null : index)}
              >
                {item.title}
              </button>
            </h3>
            <div
              className={'dl-acc__panel' + (expanded ? ' is-open' : '')}
              id={base + '-panel-' + index}
              role="region"
              aria-labelledby={base + '-btn-' + index}
            >
              <div>
                <p>{item.body}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
