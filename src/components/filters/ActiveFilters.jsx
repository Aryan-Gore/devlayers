import Icon from '../common/Icon';
import { titleCase } from '../../utils/formatters';
import './ActiveFilters.css';

/** Removable chips for every active filter. Each chip only removes ITS filter. */
export default function ActiveFilters({ state, onChange, onClear }) {
  const chips = [];
  if (state.search) chips.push({ key: 'search', label: `“${state.search}”`, kind: 'Search', remove: () => onChange({ search: '' }) });
  if (state.category) chips.push({ key: 'category', label: state.category, kind: 'Category', remove: () => onChange({ category: '' }) });
  state.frameworks.forEach((name) =>
    chips.push({ key: `fw-${name}`, label: name, kind: 'Framework', remove: () => onChange({ frameworks: state.frameworks.filter((item) => item !== name) }) }),
  );
  state.tags.forEach((tag) =>
    chips.push({ key: `tag-${tag}`, label: titleCase(tag), kind: 'Tag', remove: () => onChange({ tags: state.tags.filter((item) => item !== tag) }) }),
  );
  if (state.saved) chips.push({ key: 'saved', label: 'Saved only', kind: 'Filter', remove: () => onChange({ saved: false }) });

  if (chips.length === 0) return null;

  return (
    <ul className="activefilters" aria-label="Active filters">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button type="button" className="activefilters__chip" onClick={chip.remove} aria-label={`Remove ${chip.kind.toLowerCase()} filter: ${chip.label}`}>
            {chip.label}
            <Icon name="close" size={14} />
          </button>
        </li>
      ))}
      {chips.length > 1 && (
        <li>
          <button type="button" className="activefilters__all" onClick={onClear}>Clear all</button>
        </li>
      )}
    </ul>
  );
}
