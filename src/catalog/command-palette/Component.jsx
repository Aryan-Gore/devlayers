import { useEffect, useRef, useState } from 'react';
import './CommandPalette.css';

const COMMANDS = [
  { label: 'New project', hint: 'Create' },
  { label: 'Open settings', hint: 'Go to' },
  { label: 'Toggle dark mode', hint: 'Theme' },
  { label: 'Invite teammate', hint: 'Team' },
  { label: 'View keyboard shortcuts', hint: 'Help' },
];

export default function CommandPalette({ commands = COMMANDS, onRun }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [lastRun, setLastRun] = useState('');
  const openRef = useRef(null);
  const inputRef = useRef(null);

  const visible = commands.filter((command) => command.label.toLowerCase().includes(query.trim().toLowerCase()));

  const show = () => {
    setQuery('');
    setActive(0);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    openRef.current?.focus();
  };

  const run = (index) => {
    const command = visible[index];
    if (!command) return;
    setLastRun('Ran: ' + command.label);
    onRun?.(command);
    close();
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (open) close();
        else show();
      } else if (event.key === 'Escape' && open) {
        close();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const onInputKeyDown = (event) => {
    if (event.key === 'ArrowDown' && visible.length) {
      event.preventDefault();
      setActive((active + 1) % visible.length);
    } else if (event.key === 'ArrowUp' && visible.length) {
      event.preventDefault();
      setActive((active - 1 + visible.length) % visible.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(active);
    }
  };

  return (
    <>
      <button ref={openRef} type="button" className="dl-cmd-open" onClick={show}>
        Search commands <kbd>Ctrl K</kbd>
      </button>
      <p className="dl-cmd-last" role="status">{lastRun}</p>

      {open && (
        <div className="dl-cmd-overlay" onClick={(event) => event.target === event.currentTarget && close()}>
          <div className="dl-cmd" role="dialog" aria-modal="true" aria-label="Command palette">
            <input
              ref={inputRef}
              className="dl-cmd__input"
              type="text"
              placeholder="Type a command…"
              role="combobox"
              aria-expanded="true"
              aria-controls="dl-cmd-list"
              aria-autocomplete="list"
              aria-activedescendant={visible.length ? 'dl-cmd-' + active : undefined}
              autoComplete="off"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              onKeyDown={onInputKeyDown}
            />
            <ul className="dl-cmd__list" id="dl-cmd-list" role="listbox" aria-label="Commands">
              {visible.map((command, index) => (
                <li
                  key={command.label}
                  id={'dl-cmd-' + index}
                  role="option"
                  aria-selected={index === active}
                  onClick={() => run(index)}
                  onMouseMove={() => setActive(index)}
                >
                  {command.label}
                  <span>{command.hint}</span>
                </li>
              ))}
            </ul>
            {visible.length === 0 && <p className="dl-cmd__empty">No commands found.</p>}
          </div>
        </div>
      )}
    </>
  );
}
