import { useEffect, useId, useRef } from 'react';
import Icon from '../common/Icon';
import cx from '../../utils/cx';
import './SearchBar.css';

/**
 * Controlled search field.
 *  - onSubmit(value) fires on Enter / the Search button (callers can bypass debouncing).
 *  - onClear is optional; when given, a clear button appears for non-empty values.
 *  - shortcut: pressing "/" outside a field focuses the input.
 */
export default function SearchBar({
  value,
  onChange,
  onSubmit,
  onClear,
  placeholder = 'Search components…',
  label = 'Search components',
  buttonLabel = 'Search',
  size = 'md',
  dark = false,
  shortcut = false,
}) {
  const inputId = useId();
  const inputRef = useRef(null);

  useEffect(() => {
    if (!shortcut) return undefined;
    const onKeyDown = (event) => {
      const tag = document.activeElement?.tagName;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [shortcut]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit?.(value.trim());
  };

  return (
    <form className={cx('searchbar', `searchbar--${size}`, dark && 'searchbar--dark')} role="search" onSubmit={handleSubmit}>
      <label htmlFor={inputId} className="sr-only">{label}</label>
      <Icon name="search" size={20} className="searchbar__icon" />
      <input
        ref={inputRef}
        id={inputId}
        className="searchbar__input"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={80}
      />
      {onClear && value && (
        <button type="button" className="searchbar__clear" onClick={onClear} aria-label="Clear search">
          <Icon name="close" size={16} />
        </button>
      )}
      {shortcut && !value && <kbd className="searchbar__kbd" aria-hidden="true">/</kbd>}
      <button type="submit" className="btn btn--primary searchbar__submit">{buttonLabel}</button>
    </form>
  );
}
