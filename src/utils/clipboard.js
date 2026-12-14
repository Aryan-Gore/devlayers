/**
 * Copies text to the clipboard. Resolves to true on success and false on
 * failure, so callers can ALWAYS tell the user what happened.
 *
 * 1. Async Clipboard API (needs a secure context and permission).
 * 2. Legacy execCommand fallback through a temporary textarea. Direct DOM use
 *    is genuinely required here: there is no declarative way to run it.
 */
export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Permission denied, insecure context or document not focused: try the fallback.
    }
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  if (typeof document.execCommand !== 'function') return false;

  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.setAttribute('aria-hidden', 'true');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(area);

  try {
    area.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
