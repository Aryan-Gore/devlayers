import { useEffect, useState } from 'react';
import './TypewriterText.css';

const PHRASES = ['fast interfaces', 'accessible forms', 'delightful products'];

export default function TypewriterText({ prefix = 'We build ', phrases = PHRASES }) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setText(phrases[0]);
      return undefined;
    }

    let phrase = 0;
    let length = 0;
    let deleting = false;
    let timer;

    const tick = () => {
      const current = phrases[phrase];
      length += deleting ? -1 : 1;
      setText(current.slice(0, length));

      let delay = deleting ? 40 : 85;
      if (!deleting && length === current.length) {
        deleting = true;
        delay = 1400;
      } else if (deleting && length === 0) {
        deleting = false;
        phrase = (phrase + 1) % phrases.length;
        delay = 400;
      }
      timer = setTimeout(tick, delay);
    };

    tick();
    return () => clearTimeout(timer);
  }, [phrases]);

  return (
    <p className="dl-type">
      <span>{prefix}</span>
      <span className="dl-type__text" aria-hidden="true">{text}</span>
      <span className="dl-type__caret" aria-hidden="true" />
      <span className="dl-type__sr">{phrases.join(', ')}.</span>
    </p>
  );
}
