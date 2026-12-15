// Prism auto-highlights every <code class="language-*"> in the page when it loads and rewrites
// their innerHTML. That fights React, which owns those nodes ("The node to be removed is not a
// child of this node"). We only use Prism.tokenize(), so switch the auto-run off.
// This module must be imported BEFORE 'prismjs'.
globalThis.Prism = { ...(globalThis.Prism ?? {}), manual: true };
