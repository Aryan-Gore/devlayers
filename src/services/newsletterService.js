/**
 * Newsletter signup. Frontend-only MVP: the address is kept in localStorage.
 * Phase 7 replaces the body of subscribe() with a POST to the Spring Boot API.
 */
const KEY = 'devlayers-newsletter';

export async function subscribe(email) {
  const normalized = email.trim().toLowerCase();
  await new Promise((resolve) => setTimeout(resolve, 400));

  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!list.includes(normalized)) {
      list.push(normalized);
      localStorage.setItem(KEY, JSON.stringify(list));
    }
  } catch {
    /* storage unavailable — treat as success for the MVP */
  }
  return { ok: true };
}
