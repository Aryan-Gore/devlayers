import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon';
import { copyText } from '../../utils/clipboard';
import { useToast } from '../../context/ToastContext';
import cx from '../../utils/cx';
import './CopyButton.css';

/**
 * Copies `text` and ALWAYS reports the outcome: the button flips to "Copied!"
 * on success, and on failure a toast explains what to do instead and
 * onCopyFailed lets the parent select the text for a manual Ctrl/Cmd+C.
 */
export default function CopyButton({ text, label = 'Copy code', disabled = false, onCopyFailed }) {
  const [state, setState] = useState('idle'); // idle | copied | failed
  const timer = useRef(null);
  const toast = useToast();

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick = async () => {
    const ok = await copyText(text);
    setState(ok ? 'copied' : 'failed');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2200);

    if (!ok) {
      onCopyFailed?.();
      toast.show('Couldn’t copy automatically. The code is selected, so press Ctrl+C (⌘C on Mac).', { type: 'error', duration: 6000 });
    }
  };

  return (
    <>
      <button
        type="button"
        className={cx('copybtn', state === 'copied' && 'is-copied')}
        onClick={handleClick}
        disabled={disabled}
      >
        <Icon name={state === 'copied' ? 'check' : 'copy'} size={16} />
        {state === 'copied' ? 'Copied!' : label}
      </button>
      <span className="sr-only" role="status">
        {state === 'copied' ? 'Code copied to clipboard' : state === 'failed' ? 'Copy failed' : ''}
      </span>
    </>
  );
}
