import { forwardRef, useEffect, useState } from 'react';
import './CodeBlock.css';

export function Tokens({ tokens }) {
  return tokens.map((token, index) => {
    if (typeof token === 'string') return token;
    const content = Array.isArray(token.content) ? token.content : [token.content];
    const alias = Array.isArray(token.alias) ? token.alias.join(' ') : token.alias ?? '';
    return (
      <span key={index} className={`token ${token.type} ${alias}`.trim()}>
        <Tokens tokens={content} />
      </span>
    );
  });
}

/**
 * Read-only, highlighted code. Plain text renders immediately (so there is no
 * layout shift) and is upgraded in place once the lazy Prism chunk arrives.
 * If highlighting fails to load, the plain code simply stays.
 */
const CodeBlock = forwardRef(function CodeBlock({ code, language, label }, ref) {
  const [tokens, setTokens] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setTokens(null);
    import('../../utils/highlight')
      .then((module) => {
        if (!cancelled) setTokens(module.tokenize(code, language));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [code, language]);

  return (
    // The scrollable code area is focusable so keyboard users can scroll long lines.
    <pre ref={ref} className="codeblock" tabIndex={0} aria-label={label}>
      <code className={`language-${language}`}>{tokens ? <Tokens tokens={tokens} /> : code}</code>
    </pre>
  );
});

export default CodeBlock;
