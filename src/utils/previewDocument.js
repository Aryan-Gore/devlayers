/**
 * Builds the complete HTML document that is loaded into a sandboxed iframe.
 *
 * Security model (see PreviewFrame):
 *  - The iframe uses sandbox="allow-scripts" WITHOUT allow-same-origin, so the
 *    document gets an opaque origin and cannot touch the app's DOM, cookies or
 *    localStorage, even though it runs JavaScript.
 *  - The CSP below blocks network access, nested frames, form posts and any
 *    external resources. Previews can only use inline code and data: URIs.
 */

const CSP = [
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

const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0}
body{
  min-height:100vh;
  display:flex;
  align-items:center;
  justify-content:center;
  padding:24px;
  background:#F9FAFB;
  color:#111827;
  font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;
  line-height:1.5;
}
button,input,select,textarea{font:inherit}
`;

/** Prevents user code from closing our own <script>/<style> wrappers early. */
function escapeClosing(source, tag) {
  return String(source ?? '').replace(new RegExp(`</(${tag})`, 'gi'), '<\\/$1');
}

/**
 * @param {{html?: string, css?: string, javascript?: string}} code
 * @param {{cssVars?: Record<string,string>}} [options] CSS custom properties applied to :root
 */
export function buildPreviewDocument(code = {}, { cssVars } = {}) {
  const vars = cssVars
    ? `:root{${Object.entries(cssVars)
        .filter(([k]) => /^--[\w-]+$/.test(k))
        .map(([k, v]) => `${k}:${String(v).replace(/[;{}<>]/g, '')}`)
        .join(';')}}`
    : '';

  const script = code.javascript
    ? `<script>\n${escapeClosing(code.javascript, 'script')}\n</script>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${BASE_CSS}${vars}</style>
<style>${escapeClosing(code.css, 'style')}</style>
</head>
<body>
${code.html ?? ''}
${script}
</body>
</html>`;
}
