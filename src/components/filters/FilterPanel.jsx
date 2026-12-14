import { FRAMEWORK_NAMES } from '../../data/frameworks';
import { MAX_TAG_FILTERS } from '../../utils/queryParams';
import { titleCase } from '../../utils/formatters';
import Icon from '../common/Icon';
import cx from '../../utils/cx';
import './FilterPanel.css';

const toggleIn = (list, value) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

/**
 * Category / framework / tag / saved filters.
 *
 * It is controlled and logic-free: it reports the NEXT value of the group the
 * user touched via onChange(patch), and never touches the other groups, so
 * removing one filter can't clear an unrelated one.
 *
 * Rule shown to users: selecting more frameworks or tags narrows the results.
 */
export default function FilterPanel({ facets, state, onChange, onClear, activeCount, savedCount, id = 'filters' }) {
  const categories = facets?.categories ?? [];
  const frameworkCounts = Object.fromEntries((facets?.frameworks ?? []).map((item) => [item.name, item.count]));

  // Show the popular tags plus any selected tag that isn't among them (e.g. from a shared URL).
  const tagOptions = [...(facets?.tags ?? [])];
  for (const tag of state.tags) {
    if (!tagOptions.some((option) => option.name === tag)) tagOptions.push({ name: tag, count: null });
  }
  const tagLimitReached = state.tags.length >= MAX_TAG_FILTERS;

  return (
    <form className="filters" id={id} aria-label="Filter components" onSubmit={(event) => event.preventDefault()}>
      <div className="filters__head">
        <h2 className="filters__title">Filters</h2>
        <button type="button" className="filters__clear" onClick={onClear} disabled={activeCount === 0}>
          <Icon name="refresh" size={14} />
          Clear filters
        </button>
      </div>

      <fieldset className="filters__group">
        <legend>Category</legend>
        <label className={cx('filters__option', state.category === '' && 'is-checked')}>
          <input type="radio" name="category" checked={state.category === ''} onChange={() => onChange({ category: '' })} />
          <span>All categories</span>
        </label>
        {categories.map((category) => (
          <label key={category.name} className={cx('filters__option', state.category === category.name && 'is-checked')}>
            <input
              type="radio"
              name="category"
              checked={state.category === category.name}
              onChange={() => onChange({ category: category.name })}
            />
            <span>{category.name}</span>
            <span className="filters__count">{category.count}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="filters__group">
        <legend>Framework</legend>
        <p className="filters__hint">Components must support every framework you select.</p>
        {FRAMEWORK_NAMES.map((name) => (
          <label key={name} className={cx('filters__option', state.frameworks.includes(name) && 'is-checked')}>
            <input
              type="checkbox"
              checked={state.frameworks.includes(name)}
              onChange={() => {
                const next = toggleIn(state.frameworks, name);
                onChange({ frameworks: FRAMEWORK_NAMES.filter((item) => next.includes(item)) });
              }}
            />
            <span>{name}</span>
            <span className="filters__count">{frameworkCounts[name] ?? 0}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="filters__group">
        <legend>Tags</legend>
        <p className="filters__hint">Components must have every tag you select (up to {MAX_TAG_FILTERS}).</p>
        <div className="filters__chips">
          {tagOptions.map((tag) => {
            const checked = state.tags.includes(tag.name);
            return (
              <label key={tag.name} className={cx('filters__chip', checked && 'is-checked')}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && tagLimitReached}
                  onChange={() => onChange({ tags: toggleIn(state.tags, tag.name).sort() })}
                />
                <span>{titleCase(tag.name)}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="filters__group">
        <legend>Favorites</legend>
        <label className={cx('filters__option', state.saved && 'is-checked')}>
          <input type="checkbox" checked={state.saved} onChange={() => onChange({ saved: !state.saved })} />
          <span>Saved only</span>
          <span className="filters__count">{savedCount}</span>
        </label>
      </fieldset>
    </form>
  );
}
