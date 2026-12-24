// Commands to the server, and the message bar. Shared by the control panel and the spreadsheet page.
const $ = (id) => document.getElementById(id);
const tokenKey = 'psk-token';
const getToken = () => { try { return localStorage.getItem(tokenKey) ?? ''; } catch { return ''; } };
export async function api(path, body) {
  let res;
  try { res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-control-token': getToken() },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(8000),
  }); } catch (e) { toast('Not saved: the server did not answer. Is it running?'); throw e; }
  if (res.status === 401) {
    const t = prompt('Control token (from data/config.local.json):');
    if (t) { try { localStorage.setItem(tokenKey, t); } catch {} return api(path, body); }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { toast(json.error ?? `Error ${res.status}`); throw new Error(json.error); }
  return json;
}
// One at a time, in order: on a slow connection Win must not overtake the Pokémon picked just before it.
let queue = Promise.resolve();
export const op = (o) => (queue = queue.then(() => api('/api/op', o)).catch(() => null)); // null = refused (already shown as a toast)

let toastTimer;
export function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
