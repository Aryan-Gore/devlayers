import { useEffect, useState } from 'react';
import './LoadingButton.css';

const LABELS = { idle: 'Save changes', loading: 'Saving…', done: 'Saved' };

export default function LoadingButton({ onClick, duration = 1500 }) {
  const [state, setState] = useState('idle');

  useEffect(() => {
    if (state === 'loading') {
      const timer = setTimeout(() => setState('done'), duration);
      return () => clearTimeout(timer);
    }
    if (state === 'done') {
      const timer = setTimeout(() => setState('idle'), 1400);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [state, duration]);

  const handleClick = () => {
    onClick?.();
    setState('loading');
  };

  return (
    <>
      <button
        type="button"
        className={'dl-lbtn' + (state === 'loading' ? ' is-loading' : '') + (state === 'done' ? ' is-done' : '')}
        disabled={state === 'loading'}
        aria-busy={state === 'loading'}
        onClick={handleClick}
      >
        <span className="dl-lbtn__spinner" aria-hidden="true" />
        <span className="dl-lbtn__label">{LABELS[state]}</span>
      </button>
      <p className="dl-lbtn__status" role="status">{state === 'idle' ? '' : LABELS[state]}</p>
    </>
  );
}
