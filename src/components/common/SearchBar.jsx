import { useEffect, useRef } from 'react';
import Icon from './Icon';
import cx from '../../utils/cx';
import './SearchBar.css';

/**
 * Controlled search input with a submit button.
 * `shortcut` focuses the field when "/" is pressed outside of any input.
 */
export default function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Search components…',
  label = 'Search components',
  buttonLabel = 'Search',
  size = 'md',
  dark = false,
  shortcut = false,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (!shortcut) return undefined;
    const onKey = (event) => {
      const tag = document.activeElement?.tagName;
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shortcut]);

  const handleSubmit = (event) => {
    event.preventDefault();
    onSubmit?.(value.trim());
  };

  return (
    <form className={cx('searchbar', `searchbar--${size}`, dark && 'searchbar--dark')} role="search" onSubmit={handleSubmit}>
      <label htmlFor="searchbar-input" className="sr-only">{label}</label>
      <Icon name="search" size={20} className="searchbar__icon" />
      <input
        ref={inputRef}
        id="searchbar-input"
        className="searchbar__input"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={80}
      />
      {shortcut && !value && <kbd className="searchbar__kbd" aria-hidden="true">/</kbd>}
      <button type="submit" className="btn btn--primary searchbar__submit">{buttonLabel}</button>
    </form>
  );
}
