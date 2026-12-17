/**
 * Builds the complete HTML document that is loaded into a sandboxed iframe.
 *
 * Security model (see components/preview/PreviewFrame):
 *  - The iframe uses sandbox="allow-scripts" WITHOUT allow-same-origin, so the
 *    document gets an opaque origin and cannot touch the app's DOM, cookies or
 *    localStorage even though it runs JavaScript.
 *  - The CSP below blocks network access, nested frames, form posts and any
 *    external resource. Previews can only use inline code and data: URIs.
 *  - User code is only ever placed inside <style>/<script> text, with closing
 *    tags neutralised, and is never evaluated in the parent window.
 *
 * This is defence in depth for a public FRONTEND app. It is not a server-side
 * moderation system: community code will need review before Phase 6+.
 */

export const PREVIEW_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  'img-src data:',
  'font-src data:',
  "connect-src 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
].join('; ');

const CANVAS_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';

function baseCss({ flush }) {
  return `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;height:100%}
body{
  ${flush ? 'display:block;padding:0;' : 'display:flex;align-items:center;justify-content:center;padding:24px;'}
  min-height:100%;
  background:#F9FAFB;
  color:#111827;
  font-family:${CANVAS_FONT};
  line-height:1.5;
}
button,input,select,textarea{font:inherit}
`;
}

/**
 * Reports runtime errors from the sandboxed document to the parent page (Studio's live
 * preview shows them). The message is plain text; the parent checks the sender and the shape.
 */
const ERROR_REPORTER = `<script>
(function(){
  function send(message, line){ try { parent.postMessage({ type: 'devlayers-preview-error', message: String(message).slice(0, 300), line: line || null }, '*'); } catch (e) {} }
  window.addEventListener('error', function(e){ send(e.message || 'Script error', e.lineno); });
  window.addEventListener('unhandledrejection', function(e){ send((e.reason && e.reason.message) || e.reason || 'Unhandled promise rejection'); });
})();
</script>`;

/** Prevents code from closing our own <script>/<style> wrapper early. */
function escapeClosing(source, tag) {
  return String(source ?? '').replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
}

/**
 * @param {{html?: string, css?: string, javascript?: string}} code
 * @param {{flush?: boolean, reportErrors?: boolean}} [options]
 */
export function buildPreviewDocument(code = {}, { flush = false, reportErrors = false } = {}) {
  const script = code.javascript ? `<script>\n${escapeClosing(code.javascript, 'script')}\n</script>` : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${baseCss({ flush })}</style>
<style>${escapeClosing(code.css, 'style')}</style>
${reportErrors ? ERROR_REPORTER : ''}
</head>
<body>
${code.html ?? ''}
${script}
</body>
</html>`;
}
