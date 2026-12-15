/**
 * Syntax highlighting with Prism. This module is only ever loaded through a
 * dynamic import() from CodeBlock, so Prism is a separate lazy chunk and
 * never part of the initial bundle.
 *
 * We use Prism.tokenize() and render the tokens as React elements. Source
 * code is NEVER turned into HTML strings or injected with innerHTML, so code
 * from any author is displayed as plain text.
 *
 * prismjs bundles markup, css, clike and javascript; jsx is added here.
 */
import './prismConfig'; // must come first: disables Prism's DOM auto-highlighting
import Prism from 'prismjs';
import 'prismjs/components/prism-jsx';

/** @returns {Array<string|{type: string, content: any, alias?: string|string[]}>} */
export function tokenize(code, language) {
  const grammar = Prism.languages[language];
  return grammar ? Prism.tokenize(code, grammar) : [code];
}
